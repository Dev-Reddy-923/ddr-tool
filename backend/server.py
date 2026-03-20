from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone
import io
import pandas as pd
from emergentintegrations.llm.chat import LlmChat, UserMessage
import re

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Define Models
class DDREntry(BaseModel):
    model_config = ConfigDict(extra="ignore")
    date: Optional[str] = None
    week: Optional[str] = None
    station: Optional[str] = None
    shift: Optional[str] = None
    issue_category: Optional[str] = None
    issue_description: Optional[str] = None
    kpi_impacted: Optional[str] = None
    impact_units: Optional[str] = None
    impact_value: Optional[str] = None
    root_cause: Optional[str] = None
    evidence_link: Optional[str] = None
    owner: Optional[str] = None
    corrective_action: Optional[str] = None
    eta: Optional[str] = None
    status: Optional[str] = None
    notes: Optional[str] = None

class DDRAnalysisRequest(BaseModel):
    entries: List[DDREntry]
    region: str
    week: str

class DDRFlag(BaseModel):
    entry_index: int
    station: str
    date: Optional[str] = None
    flag_type: str
    severity: str
    field: Optional[str] = None
    message: str
    context: Optional[str] = None  # Additional context like VRID, BOL, values

class DDRAnalysisResult(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    region: str
    week: str
    total_entries: int
    flags: List[DDRFlag]
    station_observations: Dict[str, List[str]]
    common_patterns: List[str]
    generated_email: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class DDRReviewHistory(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    region: str
    week: str
    total_entries: int
    total_flags: int
    timestamp: str

class ParsedDDRResponse(BaseModel):
    entries: List[DDREntry]
    parse_errors: List[str]

# Region name mapping
REGION_NAMES = {
    "SP": "South Prairies",
    "NP": "North Prairies", 
    "BC": "British Columbia"
}

def extract_identifiers(text: str) -> dict:
    """Extract VRIDs, BOLs, parcel counts, times from text"""
    identifiers = {}
    
    if not text:
        return identifiers
    
    # Extract VRIDs (pattern like VRID 113NXYQ5L or 1161ZGNFC)
    vrid_match = re.findall(r'VRID[:\s]*([A-Z0-9]+)|([0-9]{3}[A-Z0-9]{5,})', text, re.IGNORECASE)
    if vrid_match:
        vrids = [v[0] or v[1] for v in vrid_match if v[0] or v[1]]
        if vrids:
            identifiers['vrids'] = vrids
    
    # Extract BOLs
    bol_match = re.findall(r'BOL[:\s#]*(\d+)', text, re.IGNORECASE)
    if bol_match:
        identifiers['bols'] = bol_match
    
    # Extract parcel/package counts
    pkg_match = re.findall(r'(\d{2,})\s*(?:pkgs?|parcels?|packages?)', text, re.IGNORECASE)
    if pkg_match:
        identifiers['parcels'] = pkg_match
    
    # Extract times
    time_match = re.findall(r'(\d{1,2}:\d{2}\s*(?:AM|PM)?)', text, re.IGNORECASE)
    if time_match:
        identifiers['times'] = time_match
    
    # Extract percentages
    pct_match = re.findall(r'(\d+(?:\.\d+)?)\s*%', text)
    if pct_match:
        identifiers['percentages'] = pct_match
    
    return identifiers

def format_date_short(date_str: str) -> str:
    """Format date to short format like 'Feb 2'"""
    if not date_str:
        return ""
    try:
        # Try various date formats
        for fmt in ['%m-%d-%Y', '%Y-%m-%d', '%m/%d/%Y', '%d-%m-%Y']:
            try:
                dt = datetime.strptime(date_str.strip(), fmt)
                return dt.strftime('%b %d').replace(' 0', ' ')
            except:
                continue
        return date_str
    except:
        return date_str

def build_detailed_observation(entry: DDREntry, issues: List[str]) -> str:
    """Build a detailed observation string for an entry"""
    date_str = format_date_short(entry.date)
    desc = entry.issue_description or ""
    
    # Extract identifiers from description and evidence
    desc_ids = extract_identifiers(desc)
    evidence_ids = extract_identifiers(entry.evidence_link or "")
    
    # Build context string
    context_parts = []
    
    # Add parcel count if available
    parcels = desc_ids.get('parcels', []) or evidence_ids.get('parcels', [])
    if parcels:
        context_parts.append(f"{parcels[0]} pkgs")
    
    # Add time if available
    times = desc_ids.get('times', []) or evidence_ids.get('times', [])
    if times:
        context_parts.append(f"arrived {times[0]}")
    
    # Add VRID if available
    vrids = desc_ids.get('vrids', []) or evidence_ids.get('vrids', [])
    if vrids:
        context_parts.append(f"VRID {vrids[0]}")
    
    # Add BOL if available
    bols = desc_ids.get('bols', []) or evidence_ids.get('bols', [])
    if bols:
        context_parts.append(f"BOL {bols[0]}")
    
    # Build the observation
    if context_parts:
        header = f"{date_str} – {desc[:80]}{'...' if len(desc) > 80 else ''} ({', '.join(context_parts)})"
    else:
        header = f"{date_str} – {desc[:100]}{'...' if len(desc) > 100 else ''}"
    
    return header, issues

def analyze_ddr_entries_detailed(entries: List[DDREntry], region: str, week: str) -> tuple:
    """Analyze DDR entries with detailed observations matching user's style"""
    flags = []
    station_data = {}  # station -> list of (date, entry, issues)
    pattern_counts = {}
    missing_stations = set()  # Track stations with no recent submissions
    
    for idx, entry in enumerate(entries):
        station = entry.station or "Unknown"
        if station not in station_data:
            station_data[station] = []
        
        entry_issues = []
        date_str = format_date_short(entry.date)
        desc = entry.issue_description or ""
        desc_lower = desc.lower()
        
        # Extract identifiers for context
        identifiers = extract_identifiers(desc + " " + (entry.evidence_link or ""))
        context = []
        if identifiers.get('vrids'):
            context.append(f"VRID {identifiers['vrids'][0]}")
        if identifiers.get('bols'):
            context.append(f"BOL {identifiers['bols'][0]}")
        if identifiers.get('parcels'):
            context.append(f"{identifiers['parcels'][0]} pkgs")
        context_str = ", ".join(context) if context else None
        
        # Check for missing planned vs actual timestamps (critical for late/delay issues)
        if any(kw in desc_lower for kw in ['late', 'delay', 'arrived', 'arrival']):
            # Check if planned time is mentioned
            has_planned = any(kw in desc_lower for kw in ['planned', 'scheduled', 'expected', 'eta'])
            if not has_planned:
                issue = "Planned vs. actual arrival timestamps not captured"
                entry_issues.append(issue)
                flags.append(DDRFlag(
                    entry_index=idx, station=station, date=date_str,
                    flag_type="missing_timestamp", severity="warning",
                    message=issue, context=context_str
                ))
                pattern_counts["Missing planned vs actual timestamps"] = pattern_counts.get("Missing planned vs actual timestamps", 0) + 1
        
        # Check for missing status
        if not entry.status or entry.status.strip() in ["", "N/A", "-", "None"]:
            entry_issues.append("Status is missing")
            flags.append(DDRFlag(
                entry_index=idx, station=station, date=date_str,
                flag_type="missing_field", severity="error",
                field="status", message="Status is missing", context=context_str
            ))
            pattern_counts["Missing status"] = pattern_counts.get("Missing status", 0) + 1
        
        # Check for missing owner
        if not entry.owner or entry.owner.strip() in ["", "N/A", "-", "None"]:
            entry_issues.append("Owner field is blank")
            flags.append(DDRFlag(
                entry_index=idx, station=station, date=date_str,
                flag_type="missing_field", severity="warning",
                field="owner", message="Owner field is blank", context=context_str
            ))
            pattern_counts["Missing owner"] = pattern_counts.get("Missing owner", 0) + 1
        
        # Check for missing corrective action
        if not entry.corrective_action or entry.corrective_action.strip() in ["", "N/A", "-", "None"]:
            entry_issues.append("Corrective action field is blank")
            flags.append(DDRFlag(
                entry_index=idx, station=station, date=date_str,
                flag_type="missing_field", severity="warning",
                field="corrective_action", message="Corrective action field is blank", context=context_str
            ))
            pattern_counts["Missing corrective action"] = pattern_counts.get("Missing corrective action", 0) + 1
        
        # Check for weak/missing evidence
        evidence = entry.evidence_link or ""
        evidence_lower = evidence.lower()
        has_strong_evidence = any(kw in evidence_lower for kw in ['vrid', 'bol', 'ticket', 'screenshot', 'photo'])
        
        if not evidence or evidence.strip() in ["", "N/A", "-", "None"]:
            entry_issues.append("Evidence link missing (no VRID/BOL/ticket)")
            flags.append(DDRFlag(
                entry_index=idx, station=station, date=date_str,
                flag_type="evidence_gap", severity="warning",
                field="evidence_link", message="Evidence link missing (no VRID/BOL/ticket)", context=context_str
            ))
            pattern_counts["Missing evidence"] = pattern_counts.get("Missing evidence", 0) + 1
        elif not has_strong_evidence:
            if any(kw in evidence_lower for kw in ['email', 'verbal', 'tbd', 'pending']):
                entry_issues.append(f"Evidence is partial: '{evidence[:50]}' – consider adding VRID/BOL")
                flags.append(DDRFlag(
                    entry_index=idx, station=station, date=date_str,
                    flag_type="evidence_gap", severity="warning",
                    field="evidence_link", message=f"Weak evidence: {evidence[:50]}", context=context_str
                ))
                pattern_counts["Weak evidence"] = pattern_counts.get("Weak evidence", 0) + 1
        
        # Check KPI alignment
        kpi = entry.kpi_impacted or ""
        kpi_lower = kpi.lower()
        
        # Late truck/trailer should be EDD or On-Time, not Sort Cost (unless labor impact)
        if any(kw in desc_lower for kw in ['late truck', 'late trailer', 'late amz', 'late mc', 'late amazon']):
            if 'sort cost' in kpi_lower and 'edd' not in kpi_lower and 'on-time' not in kpi_lower:
                issue = f"KPI is '{kpi}' but late freight typically impacts EDD/On-Time. Confirm if Sort Cost hours are the intended metric."
                entry_issues.append(issue)
                flags.append(DDRFlag(
                    entry_index=idx, station=station, date=date_str,
                    flag_type="kpi_mismatch", severity="warning",
                    message=issue, context=context_str
                ))
                pattern_counts["KPI alignment needs review"] = pattern_counts.get("KPI alignment needs review", 0) + 1
        
        # Label/scanner issues should be Miss-Sorts
        if any(kw in desc_lower for kw in ['label', 'scanner', 'sticker', 'barcode']):
            if 'miss' not in kpi_lower and 'sort' not in kpi_lower:
                issue = f"KPI is '{kpi}' – label/scanner issues may be better tracked as Miss-Sorts unless EDD impact is confirmed"
                entry_issues.append(issue)
                flags.append(DDRFlag(
                    entry_index=idx, station=station, date=date_str,
                    flag_type="kpi_mismatch", severity="warning",
                    message=issue, context=context_str
                ))
                pattern_counts["KPI alignment needs review"] = pattern_counts.get("KPI alignment needs review", 0) + 1
        
        # Check for inconsistent impact value/units
        impact_val = entry.impact_value or ""
        impact_units = entry.impact_units or ""
        
        # Check for mixed units (e.g., "5%" with "parcels" units)
        if '%' in impact_val and 'parcel' in impact_units.lower():
            issue = f"Impact is '{impact_val}' but unit is '{impact_units}' – needs parcel count + denominator clarity"
            entry_issues.append(issue)
            flags.append(DDRFlag(
                entry_index=idx, station=station, date=date_str,
                flag_type="unit_mismatch", severity="warning",
                message=issue, context=context_str
            ))
            pattern_counts["Impact value/unit inconsistency"] = pattern_counts.get("Impact value/unit inconsistency", 0) + 1
        
        # Check for unclear impact values (like "21 / 29 / 23" or ranges)
        if '/' in impact_val or '-' in impact_val.replace('-', '', 1):  # Allow one hyphen for negative
            if not any(c.isalpha() for c in impact_val):  # Not a VRID or text
                issue = f"Impact value '{impact_val}' is ambiguous – clarify if this is hours, parcels, or multiple entries"
                entry_issues.append(issue)
                flags.append(DDRFlag(
                    entry_index=idx, station=station, date=date_str,
                    flag_type="format_issue", severity="warning",
                    message=issue, context=context_str
                ))
        
        # Store entry data for station grouping
        if entry_issues:
            station_data[station].append({
                'date': entry.date,
                'date_short': date_str,
                'description': desc,
                'issues': entry_issues,
                'identifiers': identifiers,
                'kpi': kpi,
                'impact_value': impact_val,
                'impact_units': impact_units,
                'evidence': evidence,
                'entry': entry
            })
    
    # Build station observations in user's format
    station_observations = {}
    for station, entries_data in station_data.items():
        if not entries_data:
            continue
        
        observations = []
        
        # Group similar issues by theme
        late_entries = [e for e in entries_data if any(kw in e['description'].lower() for kw in ['late', 'delay', 'arrived'])]
        missing_entries = [e for e in entries_data if 'missing' in e['description'].lower()]
        other_entries = [e for e in entries_data if e not in late_entries and e not in missing_entries]
        
        # Process late truck entries
        if late_entries:
            if len(late_entries) > 1:
                dates = [e['date_short'] for e in late_entries]
                observations.append(f"Multiple late truck/freight entries ({', '.join(dates[:5])}{'...' if len(dates) > 5 else ''}):")
            
            for e in late_entries[:5]:  # Limit to 5 per category
                header = f"{e['date_short']} – {e['description'][:60]}{'...' if len(e['description']) > 60 else ''}"
                if e['identifiers'].get('vrids'):
                    header += f" (VRID {e['identifiers']['vrids'][0]})"
                elif e['identifiers'].get('bols'):
                    header += f" (BOL {e['identifiers']['bols'][0]})"
                elif e['identifiers'].get('parcels'):
                    header += f" ({e['identifiers']['parcels'][0]} pkgs)"
                
                observations.append(header)
                for issue in e['issues']:
                    observations.append(f"  • {issue}")
        
        # Process missing freight entries
        if missing_entries:
            if len(missing_entries) > 1:
                dates = [e['date_short'] for e in missing_entries]
                observations.append(f"Multiple 'missing freight' entries ({', '.join(dates[:5])}{'...' if len(dates) > 5 else ''}):")
            
            for e in missing_entries[:5]:
                header = f"{e['date_short']} – {e['description'][:60]}{'...' if len(e['description']) > 60 else ''}"
                observations.append(header)
                for issue in e['issues']:
                    observations.append(f"  • {issue}")
        
        # Process other entries
        for e in other_entries[:5]:
            header = f"{e['date_short']} – {e['description'][:60]}{'...' if len(e['description']) > 60 else ''}"
            if e['identifiers'].get('vrids'):
                header += f" (VRID {e['identifiers']['vrids'][0]})"
            observations.append(header)
            for issue in e['issues']:
                observations.append(f"  • {issue}")
        
        station_observations[station] = observations
    
    # Generate common patterns
    common_patterns = []
    for pattern, count in sorted(pattern_counts.items(), key=lambda x: -x[1]):
        if count >= 2:
            common_patterns.append(f"{pattern}: {count} instances")
    
    return flags, station_observations, common_patterns

async def generate_email_with_ai(region: str, week: str, entries: List[DDREntry],
                                  station_observations: Dict[str, List[str]], 
                                  common_patterns: List[str], total_entries: int, total_flags: int) -> str:
    """Generate ROM-facing email using AI in user's writing style"""
    
    api_key = os.environ.get('EMERGENT_LLM_KEY')
    if not api_key:
        return generate_template_email(region, week, station_observations, common_patterns, total_entries, total_flags)
    
    region_name = REGION_NAMES.get(region, region)
    
    # Build detailed observations for the prompt
    observations_text = ""
    for station, obs in station_observations.items():
        if obs:
            observations_text += f"\n{station}:\n"
            for o in obs:
                observations_text += f"{o}\n"
    
    # Find date range from entries
    dates = [e.date for e in entries if e.date]
    date_range = ""
    if dates:
        try:
            parsed_dates = []
            for d in dates:
                for fmt in ['%m-%d-%Y', '%Y-%m-%d', '%m/%d/%Y']:
                    try:
                        parsed_dates.append(datetime.strptime(d.strip(), fmt))
                        break
                    except:
                        continue
            if parsed_dates:
                min_date = min(parsed_dates)
                max_date = max(parsed_dates)
                date_range = f"({min_date.strftime('%b %d')} – {max_date.strftime('%b %d')})"
        except:
            pass
    
    prompt = f"""Write an email reviewing DDR data quality for {region_name} DDR entries for {week} {date_range}.

CRITICAL: Write in this EXACT style and tone (this is how I write my emails):

1. OPENER: Start with "Hi [Name]," then a warm line like "Hope you're doing well." followed by "I've completed a data quality review of the {region_name} DDR entries for {week} {date_range}. Below is a summary of key observations and targeted recommendations by station."

2. STATION SECTIONS: For each station with issues, use this format:
   - Station name in bold/caps followed by colon
   - Brief summary of the issue theme
   - Then date-specific entries with bullets for what's missing:
     Example format:
     "Feb 2 – MC 1,660 pkgs arrived 9:00 AM (BOL 430398)
       • Planned vs. actual arrival timestamps are not captured
       • Status is missing
       • Owner and corrective action fields are blank"
   
   - When multiple similar entries exist, group them:
     "Feb 3 / Feb 5 / Feb 6 – Late MC trucks (Sort Cost logged as 'Hours')
       • Impact values need clarification (sort extension minutes vs labor hours)
       • Planned vs actual arrival times are missing"

3. For KPI issues, be specific: "KPI alignment needs confirmation: this may be better tracked as Miss-Sorts unless EDD impact is confirmed"

4. For evidence issues: "Evidence/ticket reference and corrective action are missing"

5. VISIBILITY CHECK (if applicable): "As a visibility check, I haven't seen recent DDR submissions from: [stations] since [date]. This may reflect quieter operating periods; however, flagging to confirm DDR updates are still being logged as applicable."

6. CLOSING: "If you're aligned, could you please ask the SMs/Sups to update these entries, so the DDR is clean and consistent. Thanks for your continued support."

Here are the observations to include:
{observations_text}

Common patterns across the region:
{chr(10).join(f'- {p}' for p in common_patterns) if common_patterns else 'None identified'}

IMPORTANT:
- Do NOT use generic phrases like "Please try again" or "Let me know if you have questions"
- Be specific with dates, VRIDs, BOLs, parcel counts when available
- Use the exact formatting style shown above
- Keep the tone professional but warm and collaborative
- Focus on what's missing and why it matters for MD/Finance visibility
- Do NOT sound like an auditor or be critical

Write the email body only (no subject line needed):"""

    try:
        chat = LlmChat(
            api_key=api_key,
            session_id=f"ddr-email-{uuid.uuid4()}",
            system_message="You are an operations analyst writing DDR data quality review emails. Your tone is professional, warm, and collaborative. You write detailed, specific observations with dates, VRIDs, and parcel counts. You never sound like an auditor."
        ).with_model("openai", "gpt-5.2")
        
        response = await chat.send_message(UserMessage(text=prompt))
        return response
    except Exception as e:
        logging.error(f"AI email generation failed: {e}")
        return generate_template_email(region, week, station_observations, common_patterns, total_entries, total_flags)

def generate_template_email(region: str, week: str, station_observations: Dict[str, List[str]], 
                           common_patterns: List[str], total_entries: int, total_flags: int) -> str:
    """Generate email using template (fallback)"""
    
    region_name = REGION_NAMES.get(region, region)
    
    email = f"""Hi,

Hope you're doing well. I've completed a data quality review of the {region_name} DDR entries for {week}. Below is a summary of key observations and targeted recommendations by station.

"""
    
    # Station observations
    for station, obs in station_observations.items():
        if obs:
            email += f"**{station}:**\n\n"
            for o in obs:
                if o.startswith("  •"):
                    email += f"{o}\n"
                else:
                    email += f"{o}\n"
            email += "\n"
    
    # Common patterns
    if common_patterns:
        email += "**Common patterns across the region:**\n"
        for pattern in common_patterns:
            email += f"• {pattern}\n"
        email += "\n"
    
    # Closing
    email += f"""If you're aligned, could you please ask the SMs/Sups to update these entries, so the DDR is clean and consistent before MD/Finance visibility. Thanks for your continued support."""
    
    return email

def parse_excel_to_entries(df: pd.DataFrame) -> tuple:
    """Parse DataFrame to DDR entries"""
    entries = []
    errors = []
    
    # Normalize column names
    column_map = {
        'date': ['date', 'date (mm-dd-yyyy)', 'date(mm-dd-yyyy)'],
        'week': ['week', 'wk'],
        'station': ['station', 'site', 'location'],
        'shift': ['shift', 'shift type'],
        'issue_category': ['issue category', 'category', 'issue type'],
        'issue_description': ['issue description', 'description', 'issue', 'details'],
        'kpi_impacted': ['kpi impacted', 'kpi', 'kpi affected', 'impacted kpi'],
        'impact_units': ['impact units', 'units', 'unit'],
        'impact_value': ['impact value', 'value', 'impact'],
        'root_cause': ['root cause', 'cause', 'reason'],
        'evidence_link': ['evidence link', 'evidence', 'evidence link (progression/vrid/horasphere/others)', 'proof', 'link'],
        'owner': ['owner', 'responsible', 'assigned to'],
        'corrective_action': ['corrective action', 'action', 'resolution', 'fix'],
        'eta': ['eta', 'expected', 'target date', 'due date'],
        'status': ['status', 'state', 'progress'],
        'notes': ['notes', 'comments', 'remarks', 'additional notes'],
    }
    
    # Create normalized column mapping
    df_columns_lower = {col.lower().strip(): col for col in df.columns}
    normalized_columns = {}
    
    for std_name, variants in column_map.items():
        for variant in variants:
            if variant in df_columns_lower:
                normalized_columns[std_name] = df_columns_lower[variant]
                break
    
    for idx, row in df.iterrows():
        try:
            entry_data = {}
            for std_name, actual_col in normalized_columns.items():
                value = row.get(actual_col, None)
                if pd.isna(value):
                    value = None
                else:
                    value = str(value).strip()
                entry_data[std_name] = value
            
            # Skip completely empty rows
            if all(v is None or v == '' for v in entry_data.values()):
                continue
                
            entries.append(DDREntry(**entry_data))
        except Exception as e:
            errors.append(f"Row {idx + 2}: {str(e)}")
    
    return entries, errors

# Routes
@api_router.get("/")
async def root():
    return {"message": "DDR Review System API"}

@api_router.post("/ddr/parse-excel", response_model=ParsedDDRResponse)
async def parse_excel(file: UploadFile = File(...)):
    """Parse uploaded Excel file to DDR entries"""
    try:
        contents = await file.read()
        df = pd.read_excel(io.BytesIO(contents))
        entries, errors = parse_excel_to_entries(df)
        return ParsedDDRResponse(entries=entries, parse_errors=errors)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse Excel: {str(e)}")

@api_router.post("/ddr/parse-text", response_model=ParsedDDRResponse)
async def parse_text(data: dict):
    """Parse pasted text (tab-separated or CSV) to DDR entries"""
    try:
        text = data.get("text", "")
        if not text.strip():
            return ParsedDDRResponse(entries=[], parse_errors=["Empty input"])
        
        # Try tab-separated first, then comma
        try:
            df = pd.read_csv(io.StringIO(text), sep='\t')
            if len(df.columns) < 3:
                df = pd.read_csv(io.StringIO(text), sep=',')
        except:
            df = pd.read_csv(io.StringIO(text), sep=',')
        
        entries, errors = parse_excel_to_entries(df)
        return ParsedDDRResponse(entries=entries, parse_errors=errors)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse text: {str(e)}")

@api_router.post("/ddr/analyze", response_model=DDRAnalysisResult)
async def analyze_ddr(request: DDRAnalysisRequest):
    """Analyze DDR entries and generate email"""
    try:
        flags, station_observations, common_patterns = analyze_ddr_entries_detailed(
            request.entries, request.region, request.week
        )
        
        # Generate email
        email = await generate_email_with_ai(
            request.region, 
            request.week,
            request.entries,
            station_observations,
            common_patterns,
            len(request.entries),
            len(flags)
        )
        
        result = DDRAnalysisResult(
            region=request.region,
            week=request.week,
            total_entries=len(request.entries),
            flags=flags,
            station_observations=station_observations,
            common_patterns=common_patterns,
            generated_email=email
        )
        
        # Save to history
        doc = result.model_dump()
        doc['timestamp'] = doc['timestamp'].isoformat()
        # Convert flags to dict for MongoDB
        doc['flags'] = [f.model_dump() for f in flags]
        await db.ddr_reviews.insert_one(doc)
        
        return result
    except Exception as e:
        logging.error(f"Analysis failed: {e}")
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")

@api_router.get("/ddr/history", response_model=List[DDRReviewHistory])
async def get_history():
    """Get DDR review history"""
    reviews = await db.ddr_reviews.find({}, {"_id": 0}).sort("timestamp", -1).to_list(100)
    
    history = []
    for r in reviews:
        history.append(DDRReviewHistory(
            id=r.get('id', ''),
            region=r.get('region', ''),
            week=r.get('week', ''),
            total_entries=r.get('total_entries', 0),
            total_flags=len(r.get('flags', [])),
            timestamp=r.get('timestamp', '')
        ))
    
    return history

@api_router.get("/ddr/history/{review_id}")
async def get_review_detail(review_id: str):
    """Get specific review details"""
    review = await db.ddr_reviews.find_one({"id": review_id}, {"_id": 0})
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    return review

@api_router.delete("/ddr/history/{review_id}")
async def delete_review(review_id: str):
    """Delete a review from history"""
    result = await db.ddr_reviews.delete_one({"id": review_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Review not found")
    return {"message": "Review deleted"}

class ApprovedEntryRequest(BaseModel):
    date: Optional[str] = None
    week: Optional[str] = None
    station: Optional[str] = None
    shift: Optional[str] = None
    issue_category: Optional[str] = None
    issue_description: Optional[str] = None
    kpi_impacted: Optional[str] = None
    impact_units: Optional[str] = None
    impact_value: Optional[str] = None
    root_cause: Optional[str] = None
    evidence_link: Optional[str] = None
    owner: Optional[str] = None
    corrective_action: Optional[str] = None
    eta: Optional[str] = None
    status: Optional[str] = None
    notes: Optional[str] = None
    approved_flags: List[str] = []

class GenerateEmailRequest(BaseModel):
    region: str
    week: str
    approved_entries: List[ApprovedEntryRequest]

class InsightsRequest(BaseModel):
    entries: List[DDREntry]
    kpi_filter: Optional[str] = None
    station_filter: Optional[str] = None

class ContributorInsight(BaseModel):
    category: str
    count: int
    total_impact: float
    impact_unit: str
    percentage: float
    stations: List[str]
    sample_issues: List[str]

class StationInsight(BaseModel):
    station: str
    count: int
    total_impact: float
    top_issues: List[str]

class KPIInsight(BaseModel):
    kpi: str
    total_entries: int
    total_impact: float
    impact_unit: str
    top_contributors: List[ContributorInsight]
    station_breakdown: List[StationInsight]
    trend_by_week: Dict[str, int]
    root_causes: List[Dict[str, Any]]

class InsightsResponse(BaseModel):
    available_kpis: List[str]
    available_stations: List[str]
    selected_kpi: Optional[str]
    selected_station: Optional[str]
    insights: Optional[KPIInsight]
    summary: Dict[str, Any]

def analyze_kpi_insights(entries: List[DDREntry], kpi_filter: Optional[str] = None, station_filter: Optional[str] = None) -> InsightsResponse:
    """Analyze DDR entries to generate KPI insights"""
    
    # Filter by station first if specified
    if station_filter and station_filter != "all":
        entries = [e for e in entries if e.station and e.station.upper() == station_filter.upper()]
    
    # Get all unique stations
    all_stations = sorted(list(set(e.station for e in entries if e.station and e.station.strip())))
    
    # Get all unique KPIs
    all_kpis = {}
    for entry in entries:
        kpi = entry.kpi_impacted
        if kpi and kpi.strip():
            kpi_normalized = kpi.strip().upper()
            if kpi_normalized not in all_kpis:
                all_kpis[kpi_normalized] = kpi.strip()
    
    available_kpis = list(all_kpis.values())
    
    # Overall summary
    summary = {
        "total_entries": len(entries),
        "total_stations": len(set(e.station for e in entries if e.station)),
        "date_range": {
            "start": min((e.date for e in entries if e.date), default=""),
            "end": max((e.date for e in entries if e.date), default="")
        },
        "kpi_distribution": {}
    }
    
    # Count entries per KPI
    for entry in entries:
        kpi = entry.kpi_impacted
        if kpi and kpi.strip():
            kpi_key = kpi.strip()
            summary["kpi_distribution"][kpi_key] = summary["kpi_distribution"].get(kpi_key, 0) + 1
    
    if not kpi_filter:
        return InsightsResponse(
            available_kpis=available_kpis,
            available_stations=all_stations,
            selected_kpi=None,
            selected_station=station_filter,
            insights=None,
            summary=summary
        )
    
    # Filter entries for selected KPI
    kpi_entries = [e for e in entries if e.kpi_impacted and kpi_filter.upper() in e.kpi_impacted.upper()]
    
    if not kpi_entries:
        return InsightsResponse(
            available_kpis=available_kpis,
            available_stations=all_stations,
            selected_kpi=kpi_filter,
            selected_station=station_filter,
            insights=None,
            summary=summary
        )
    
    # Analyze contributors by issue category
    category_data = {}
    for entry in kpi_entries:
        category = entry.issue_category or "Uncategorized"
        if category not in category_data:
            category_data[category] = {
                "count": 0,
                "impacts": [],
                "stations": set(),
                "issues": []
            }
        category_data[category]["count"] += 1
        category_data[category]["stations"].add(entry.station or "Unknown")
        if entry.issue_description:
            category_data[category]["issues"].append(entry.issue_description[:100])
        
        # Parse impact value
        try:
            impact_val = entry.impact_value or ""
            # Extract numeric value
            import re
            numbers = re.findall(r'[\d.]+', impact_val)
            if numbers:
                category_data[category]["impacts"].append(float(numbers[0]))
        except:
            pass
    
    # Determine impact unit based on KPI
    impact_unit = "entries"
    if "SPLH" in kpi_filter.upper():
        impact_unit = "parcels/hour"
    elif "SORT COST" in kpi_filter.upper() or "HOUR" in kpi_filter.upper():
        impact_unit = "hours"
    elif "EDD" in kpi_filter.upper() or "ON-TIME" in kpi_filter.upper():
        impact_unit = "parcels"
    elif "FDA" in kpi_filter.upper():
        impact_unit = "parcels"
    elif "MISS" in kpi_filter.upper():
        impact_unit = "parcels"
    
    # Build top contributors
    total_count = len(kpi_entries)
    total_impact = sum(sum(d["impacts"]) for d in category_data.values())
    
    top_contributors = []
    for category, data in sorted(category_data.items(), key=lambda x: -x[1]["count"]):
        cat_impact = sum(data["impacts"]) if data["impacts"] else data["count"]
        top_contributors.append(ContributorInsight(
            category=category,
            count=data["count"],
            total_impact=cat_impact,
            impact_unit=impact_unit,
            percentage=round((data["count"] / total_count) * 100, 1) if total_count > 0 else 0,
            stations=list(data["stations"])[:5],
            sample_issues=data["issues"][:3]
        ))
    
    # Station breakdown
    station_data = {}
    for entry in kpi_entries:
        station = entry.station or "Unknown"
        if station not in station_data:
            station_data[station] = {
                "count": 0,
                "impacts": [],
                "issues": []
            }
        station_data[station]["count"] += 1
        if entry.issue_description:
            station_data[station]["issues"].append(entry.issue_description[:50])
        try:
            impact_val = entry.impact_value or ""
            numbers = re.findall(r'[\d.]+', impact_val)
            if numbers:
                station_data[station]["impacts"].append(float(numbers[0]))
        except:
            pass
    
    station_breakdown = []
    for station, data in sorted(station_data.items(), key=lambda x: -x[1]["count"]):
        station_breakdown.append(StationInsight(
            station=station,
            count=data["count"],
            total_impact=sum(data["impacts"]) if data["impacts"] else data["count"],
            top_issues=list(set(data["issues"]))[:3]
        ))
    
    # Trend by week
    week_data = {}
    for entry in kpi_entries:
        week = entry.week or "Unknown"
        week_data[week] = week_data.get(week, 0) + 1
    
    # Root causes analysis
    root_cause_data = {}
    for entry in kpi_entries:
        cause = entry.root_cause or "Not specified"
        if cause.strip() and cause.strip() not in ["", "N/A", "-"]:
            root_cause_data[cause] = root_cause_data.get(cause, 0) + 1
    
    root_causes = [{"cause": k, "count": v} for k, v in sorted(root_cause_data.items(), key=lambda x: -x[1])[:10]]
    
    kpi_insight = KPIInsight(
        kpi=kpi_filter,
        total_entries=len(kpi_entries),
        total_impact=total_impact if total_impact > 0 else len(kpi_entries),
        impact_unit=impact_unit,
        top_contributors=top_contributors[:10],
        station_breakdown=station_breakdown[:10],
        trend_by_week=week_data,
        root_causes=root_causes
    )
    
    return InsightsResponse(
        available_kpis=available_kpis,
        available_stations=all_stations,
        selected_kpi=kpi_filter,
        selected_station=station_filter,
        insights=kpi_insight,
        summary=summary
    )

@api_router.post("/ddr/generate-email")
async def generate_email_from_approved(request: GenerateEmailRequest):
    """Generate email from user-approved observations only"""
    try:
        region_name = REGION_NAMES.get(request.region, request.region)
        
        # Group entries by station
        station_entries = {}
        for entry in request.approved_entries:
            station = entry.station or "Unknown"
            if station not in station_entries:
                station_entries[station] = []
            station_entries[station].append(entry)
        
        # Build observations text for AI
        observations_text = ""
        for station, entries in station_entries.items():
            observations_text += f"\n**{station}:**\n"
            for entry in entries:
                date_short = format_date_short(entry.date) if entry.date else ""
                desc = entry.issue_description or ""
                
                # Extract identifiers
                identifiers = extract_identifiers(desc + " " + (entry.evidence_link or ""))
                context_parts = []
                if identifiers.get('vrids'):
                    context_parts.append(f"VRID {identifiers['vrids'][0]}")
                if identifiers.get('bols'):
                    context_parts.append(f"BOL {identifiers['bols'][0]}")
                if identifiers.get('parcels'):
                    context_parts.append(f"{identifiers['parcels'][0]} pkgs")
                
                context = f" ({', '.join(context_parts)})" if context_parts else ""
                
                observations_text += f"\n{date_short} – {desc[:80]}{'...' if len(desc) > 80 else ''}{context}\n"
                for flag in entry.approved_flags:
                    observations_text += f"  • {flag}\n"
        
        api_key = os.environ.get('EMERGENT_LLM_KEY')
        if not api_key:
            # Fallback to simple template
            email = f"""Hi,

Hope you're doing well. I've completed a data quality review of the {region_name} DDR entries for {request.week}. Below is a summary of key observations and targeted recommendations by station.

{observations_text}

If you're aligned, could you please ask the SMs/Sups to update these entries, so the DDR is clean and consistent before MD/Finance visibility. Thanks for your continued support."""
            
            # Save to history
            doc = {
                "id": str(uuid.uuid4()),
                "region": request.region,
                "week": request.week,
                "total_entries": len(request.approved_entries),
                "flags": [],
                "station_observations": station_entries,
                "common_patterns": [],
                "generated_email": email,
                "timestamp": datetime.now(timezone.utc).isoformat()
            }
            await db.ddr_reviews.insert_one(doc)
            
            return {"email": email}
        
        prompt = f"""Write an email reviewing DDR data quality for {region_name} DDR entries for {request.week}.

CRITICAL: Write in this EXACT style and tone (this is how I write my emails):

1. OPENER: Start with "Hi [Name]," then "Hope you're doing well." followed by "I've completed a data quality review of the {region_name} DDR entries for {request.week}. Below is a summary of key observations and targeted recommendations by station."

2. STATION SECTIONS: For each station, use this format:
   **STATION_NAME:**
   Brief summary of issues, then date-specific entries with bullets:
   
   "Feb 2 – Issue description (VRID/BOL/pkgs if available)
     • First observation
     • Second observation"
   
   When multiple similar entries exist, group them:
   "Feb 3 / Feb 5 / Feb 6 – Late MC trucks
     • Planned vs actual arrival times are missing
     • Status and corrective action fields are blank"

3. CLOSING: "If you're aligned, could you please ask the SMs/Sups to update these entries, so the DDR is clean and consistent. Thanks for your continued support."

Here are the APPROVED observations to include (user has reviewed and approved these):
{observations_text}

IMPORTANT:
- ONLY include the observations listed above - the user has already reviewed and approved these
- Be specific with dates, VRIDs, BOLs, parcel counts when available
- Keep the tone professional, warm, and collaborative
- Do NOT sound like an auditor

Write the email body only (no subject line):"""

        try:
            chat = LlmChat(
                api_key=api_key,
                session_id=f"ddr-email-{uuid.uuid4()}",
                system_message="You are an operations analyst writing DDR data quality review emails. Your tone is professional, warm, and collaborative. You write detailed, specific observations with dates, VRIDs, and parcel counts. You never sound like an auditor."
            ).with_model("openai", "gpt-5.2")
            
            response = await chat.send_message(UserMessage(text=prompt))
            email = response
        except Exception as e:
            logging.error(f"AI email generation failed: {e}")
            email = f"""Hi,

Hope you're doing well. I've completed a data quality review of the {region_name} DDR entries for {request.week}. Below is a summary of key observations and targeted recommendations by station.

{observations_text}

If you're aligned, could you please ask the SMs/Sups to update these entries, so the DDR is clean and consistent before MD/Finance visibility. Thanks for your continued support."""
        
        # Save to history
        doc = {
            "id": str(uuid.uuid4()),
            "region": request.region,
            "week": request.week,
            "total_entries": len(request.approved_entries),
            "flags": [],
            "station_observations": {},
            "common_patterns": [],
            "generated_email": email,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
        await db.ddr_reviews.insert_one(doc)
        
        return {"email": email}
        
    except Exception as e:
        logging.error(f"Email generation failed: {e}")
        raise HTTPException(status_code=500, detail=f"Email generation failed: {str(e)}")

def format_date_short(date_str: str) -> str:
    """Format date to short format like 'Feb 2' - handles Excel serial dates"""
    if not date_str:
        return ""
    
    date_str = str(date_str).strip()
    
    try:
        # Check if it's an Excel serial date number (5 digits like 45664)
        try:
            num_val = float(date_str)
            if num_val > 40000 and num_val < 60000 and '-' not in date_str and '/' not in date_str:
                # Excel serial date - convert to date
                # Excel epoch is December 30, 1899
                from datetime import timedelta
                excel_epoch = datetime(1899, 12, 30)
                dt = excel_epoch + timedelta(days=num_val)
                return dt.strftime('%b %d').replace(' 0', ' ')
        except (ValueError, TypeError):
            pass
        
        # Try standard date formats
        for fmt in ['%m-%d-%Y', '%Y-%m-%d', '%m/%d/%Y', '%d-%m-%Y', '%m-%d-%y', '%m/%d/%y']:
            try:
                dt = datetime.strptime(date_str.strip(), fmt)
                return dt.strftime('%b %d').replace(' 0', ' ')
            except:
                continue
        return date_str
    except:
        return date_str

def format_date_full(date_str: str) -> str:
    """Format date to MM/DD/YYYY format - handles Excel serial dates"""
    if not date_str:
        return ""
    
    date_str = str(date_str).strip()
    
    try:
        # Check if it's an Excel serial date number
        try:
            num_val = float(date_str)
            if num_val > 40000 and num_val < 60000 and '-' not in date_str and '/' not in date_str:
                from datetime import timedelta
                excel_epoch = datetime(1899, 12, 30)
                dt = excel_epoch + timedelta(days=num_val)
                return dt.strftime('%m/%d/%Y')
        except (ValueError, TypeError):
            pass
        
        # Try standard date formats
        for fmt in ['%m-%d-%Y', '%Y-%m-%d', '%m/%d/%Y', '%d-%m-%Y', '%m-%d-%y', '%m/%d/%y']:
            try:
                dt = datetime.strptime(date_str.strip(), fmt)
                return dt.strftime('%m/%d/%Y')
            except:
                continue
        return date_str
    except:
        return date_str

@api_router.post("/ddr/insights", response_model=InsightsResponse)
async def get_insights(request: InsightsRequest):
    """Get KPI insights from DDR entries"""
    try:
        return analyze_kpi_insights(request.entries, request.kpi_filter, request.station_filter)
    except Exception as e:
        logging.error(f"Insights generation failed: {e}")
        raise HTTPException(status_code=500, detail=f"Insights generation failed: {str(e)}")

# ==================== SUNRISE/SUNSET REPORT ANALYSIS ====================

class SunriseSunsetEntry(BaseModel):
    model_config = ConfigDict(extra="ignore")
    date: Optional[str] = None
    station: Optional[str] = None
    total_volume: Optional[str] = None
    amazon: Optional[str] = None
    mtc: Optional[str] = None
    pur: Optional[str] = None
    fda: Optional[str] = None
    rdp: Optional[str] = None
    edd: Optional[str] = None
    csat: Optional[str] = None
    total_routes: Optional[str] = None
    sorters: Optional[str] = None
    route_risk: Optional[str] = None
    wave_0: Optional[str] = None
    wave_1: Optional[str] = None
    wave_2: Optional[str] = None
    wave_3: Optional[str] = None
    trailer_status: Optional[str] = None
    mtc_truck_status: Optional[str] = None
    notes: Optional[str] = None

class SunriseSunsetInsightsRequest(BaseModel):
    entries: List[SunriseSunsetEntry]
    station_filter: Optional[str] = None
    kpi_filter: Optional[str] = None
    date_start: Optional[str] = None
    date_end: Optional[str] = None

class SunriseSunsetInsightsResponse(BaseModel):
    available_stations: List[str]
    available_kpis: List[str]
    date_range: Dict[str, str]
    summary: Dict[str, Any]
    kpi_trends: Dict[str, List[Dict[str, Any]]]
    station_performance: List[Dict[str, Any]]
    volume_trends: List[Dict[str, Any]]
    alerts: List[Dict[str, Any]]

def parse_percentage(val: str) -> Optional[float]:
    if not val:
        return None
    try:
        cleaned = str(val).replace('%', '').strip()
        return float(cleaned)
    except:
        return None

def parse_number(val: str) -> Optional[float]:
    if not val:
        return None
    try:
        cleaned = re.sub(r'[^\d.]', '', str(val).split()[0] if val else '')
        return float(cleaned) if cleaned else None
    except:
        return None

def analyze_sunrise_sunset(entries: List[SunriseSunsetEntry], station_filter: Optional[str] = None, 
                           kpi_filter: Optional[str] = None, date_start: Optional[str] = None, 
                           date_end: Optional[str] = None) -> SunriseSunsetInsightsResponse:
    if station_filter and station_filter != "all":
        entries = [e for e in entries if e.station and e.station.upper() == station_filter.upper()]
    
    all_stations = sorted(list(set(e.station for e in entries if e.station)))
    all_dates = sorted(list(set(e.date for e in entries if e.date)))
    available_kpis = ["FDA", "RDP", "EDD", "CSAT"]
    
    total_entries = len(entries)
    total_volume = sum(parse_number(e.total_volume) or 0 for e in entries)
    avg_sorters = sum(parse_number(e.sorters) or 0 for e in entries) / max(total_entries, 1)
    
    fda_values = [parse_percentage(e.fda) for e in entries if parse_percentage(e.fda) is not None]
    rdp_values = [parse_percentage(e.rdp) for e in entries if parse_percentage(e.rdp) is not None]
    edd_values = [parse_percentage(e.edd) for e in entries if parse_percentage(e.edd) is not None]
    csat_values = [parse_percentage(e.csat) for e in entries if parse_percentage(e.csat) is not None]
    
    summary = {
        "total_entries": total_entries,
        "total_stations": len(all_stations),
        "total_volume": total_volume,
        "avg_sorters": round(avg_sorters, 1),
        "kpi_averages": {
            "FDA": round(sum(fda_values) / max(len(fda_values), 1), 1) if fda_values else None,
            "RDP": round(sum(rdp_values) / max(len(rdp_values), 1), 1) if rdp_values else None,
            "EDD": round(sum(edd_values) / max(len(edd_values), 1), 1) if edd_values else None,
            "CSAT": round(sum(csat_values) / max(len(csat_values), 1), 2) if csat_values else None,
        },
        "date_range": {"start": min(all_dates) if all_dates else "", "end": max(all_dates) if all_dates else ""}
    }
    
    kpi_trends = {"FDA": [], "RDP": [], "EDD": [], "CSAT": []}
    date_grouped = {}
    for entry in entries:
        if not entry.date:
            continue
        if entry.date not in date_grouped:
            date_grouped[entry.date] = []
        date_grouped[entry.date].append(entry)
    
    for date in sorted(date_grouped.keys()):
        date_entries = date_grouped[date]
        fda_day = [parse_percentage(e.fda) for e in date_entries if parse_percentage(e.fda) is not None]
        rdp_day = [parse_percentage(e.rdp) for e in date_entries if parse_percentage(e.rdp) is not None]
        edd_day = [parse_percentage(e.edd) for e in date_entries if parse_percentage(e.edd) is not None]
        csat_day = [parse_percentage(e.csat) for e in date_entries if parse_percentage(e.csat) is not None]
        
        if fda_day:
            kpi_trends["FDA"].append({"date": date, "value": round(sum(fda_day) / len(fda_day), 1), "count": len(fda_day)})
        if rdp_day:
            kpi_trends["RDP"].append({"date": date, "value": round(sum(rdp_day) / len(rdp_day), 1), "count": len(rdp_day)})
        if edd_day:
            kpi_trends["EDD"].append({"date": date, "value": round(sum(edd_day) / len(edd_day), 1), "count": len(edd_day)})
        if csat_day:
            kpi_trends["CSAT"].append({"date": date, "value": round(sum(csat_day) / len(csat_day), 2), "count": len(csat_day)})
    
    station_performance = []
    station_grouped = {}
    for entry in entries:
        if not entry.station:
            continue
        if entry.station not in station_grouped:
            station_grouped[entry.station] = []
        station_grouped[entry.station].append(entry)
    
    for station, station_entries in station_grouped.items():
        fda_st = [parse_percentage(e.fda) for e in station_entries if parse_percentage(e.fda) is not None]
        rdp_st = [parse_percentage(e.rdp) for e in station_entries if parse_percentage(e.rdp) is not None]
        edd_st = [parse_percentage(e.edd) for e in station_entries if parse_percentage(e.edd) is not None]
        csat_st = [parse_percentage(e.csat) for e in station_entries if parse_percentage(e.csat) is not None]
        vol_st = [parse_number(e.total_volume) for e in station_entries if parse_number(e.total_volume) is not None]
        
        station_performance.append({
            "station": station,
            "entries": len(station_entries),
            "avg_volume": round(sum(vol_st) / max(len(vol_st), 1), 0) if vol_st else None,
            "total_volume": sum(vol_st) if vol_st else 0,
            "avg_fda": round(sum(fda_st) / len(fda_st), 1) if fda_st else None,
            "avg_rdp": round(sum(rdp_st) / len(rdp_st), 1) if rdp_st else None,
            "avg_edd": round(sum(edd_st) / len(edd_st), 1) if edd_st else None,
            "avg_csat": round(sum(csat_st) / len(csat_st), 2) if csat_st else None,
        })
    
    station_performance.sort(key=lambda x: x.get("total_volume") or 0, reverse=True)
    
    volume_trends = []
    for date in sorted(date_grouped.keys()):
        date_entries = date_grouped[date]
        vol_day = [parse_number(e.total_volume) for e in date_entries if parse_number(e.total_volume) is not None]
        if vol_day:
            volume_trends.append({"date": date, "total_volume": sum(vol_day), "avg_volume": round(sum(vol_day) / len(vol_day), 0), "stations_reporting": len(vol_day)})
    
    alerts = []
    for entry in entries:
        fda_val = parse_percentage(entry.fda)
        if fda_val is not None and fda_val < 95:
            alerts.append({"type": "FDA_LOW", "station": entry.station, "date": entry.date, "value": fda_val, "message": f"FDA below target at {fda_val}%", "severity": "high" if fda_val < 90 else "medium"})
        rdp_val = parse_percentage(entry.rdp)
        if rdp_val is not None and rdp_val < 95:
            alerts.append({"type": "RDP_LOW", "station": entry.station, "date": entry.date, "value": rdp_val, "message": f"RDP below target at {rdp_val}%", "severity": "high" if rdp_val < 90 else "medium"})
        edd_val = parse_percentage(entry.edd)
        if edd_val is not None and edd_val < 95:
            alerts.append({"type": "EDD_LOW", "station": entry.station, "date": entry.date, "value": edd_val, "message": f"EDD below target at {edd_val}%", "severity": "high" if edd_val < 90 else "medium"})
        if entry.notes and any(kw in entry.notes.lower() for kw in ['delay', 'late', 'risk', 'issue']):
            alerts.append({"type": "OPERATIONAL", "station": entry.station, "date": entry.date, "value": None, "message": entry.notes[:100], "severity": "medium"})
    
    severity_order = {"high": 0, "medium": 1, "low": 2}
    alerts.sort(key=lambda x: severity_order.get(x.get("severity", "low"), 2))
    
    return SunriseSunsetInsightsResponse(
        available_stations=all_stations, available_kpis=available_kpis,
        date_range={"start": min(all_dates) if all_dates else "", "end": max(all_dates) if all_dates else ""},
        summary=summary, kpi_trends=kpi_trends, station_performance=station_performance,
        volume_trends=volume_trends, alerts=alerts[:50]
    )

@api_router.post("/sunrise-sunset/insights", response_model=SunriseSunsetInsightsResponse)
async def get_sunrise_sunset_insights(request: SunriseSunsetInsightsRequest):
    try:
        return analyze_sunrise_sunset(request.entries, request.station_filter, request.kpi_filter, request.date_start, request.date_end)
    except Exception as e:
        logging.error(f"Sunrise/Sunset insights generation failed: {e}")
        raise HTTPException(status_code=500, detail=f"Insights generation failed: {str(e)}")

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
