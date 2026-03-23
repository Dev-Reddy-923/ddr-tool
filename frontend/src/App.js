"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import { Toaster, toast } from "sonner";
import AMPMDashboard from "@/components/AMPMDashboard";
import WeeklyDDRReport from "@/components/WeeklyDDRReport";
import { 
  FileSpreadsheet, 
  ClipboardPaste, 
  History, 
  Send, 
  AlertTriangle, 
  AlertCircle,
  Copy,
  Check,
  Loader2,
  ChevronRight,
  Trash2,
  Eye,
  Sun,
  Moon,
  Menu,
  X,
  Upload,
  FileText,
  CheckCircle2,
  XCircle,
  Filter,
  RotateCcw,
  BarChart3,
  TrendingUp,
  TrendingDown,
  Building2,
  Target,
  PieChart,
  Clock,
  ArrowLeft,
  ExternalLink,
  Plus,
  FolderOpen,
  Sunrise,
  Activity,
  Truck,
  Users,
  Calendar,
  Gauge,
  ClipboardList
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";

// Use Next's rewrite for local/prod: `/api/*` is forwarded to the FastAPI backend.
const API = "/api";

const ALL_REGIONS = [
  { value: "all", label: "All Regions" },
  { value: "SP", label: "SP - South Prairies" },
  { value: "NP", label: "NP - North Prairies" },
  { value: "BC", label: "BC - British Columbia" },
];

// Format date to MM/DD/YYYY
const formatDate = (dateStr) => {
  if (!dateStr) return "";
  
  const str = String(dateStr).trim();
  
  try {
    // Check if it's an Excel serial date number
    const numVal = parseFloat(str);
    if (!isNaN(numVal) && numVal > 40000 && numVal < 60000 && !str.includes("-") && !str.includes("/")) {
      const excelEpoch = new Date(1899, 11, 30);
      const jsDate = new Date(excelEpoch.getTime() + numVal * 24 * 60 * 60 * 1000);
      const month = jsDate.getMonth() + 1;
      const day = jsDate.getDate();
      const year = jsDate.getFullYear();
      return `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}/${year}`;
    }
    
    let parts;
    if (str.includes("-")) {
      parts = str.split("-");
    } else if (str.includes("/")) {
      parts = str.split("/");
    } else {
      return str;
    }
    
    if (parts.length !== 3) return str;
    
    let month, day, year;
    const p0 = parseInt(parts[0]);
    const p1 = parseInt(parts[1]);
    const p2 = parseInt(parts[2]);
    
    if (p0 > 31) {
      year = p0; month = p1; day = p2;
    } else if (p2 > 31) {
      if (p0 > 12) {
        day = p0; month = p1; year = p2;
      } else {
        month = p0; day = p1; year = p2;
      }
    } else {
      month = p0; day = p1; year = p2;
    }
    
    if (year < 100) {
      year = year > 50 ? 1900 + year : 2000 + year;
    }
    
    return `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}/${year}`;
  } catch {
    return str;
  }
};

const formatTimestamp = (date) => {
  if (!date) return "";
  const d = new Date(date);
  return d.toLocaleString('en-US', {
    month: '2-digit', day: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true
  });
};

function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState("review");
  const [inputMethod, setInputMethod] = useState("upload");
  
  // Form state
  const [region, setRegion] = useState("all");
  const [selectedWeeks, setSelectedWeeks] = useState([]);
  const [selectedStation, setSelectedStation] = useState("all");
  const [pasteData, setPasteData] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [lastParseTimestamp, setLastParseTimestamp] = useState(null);
  const [uploadedFiles, setUploadedFiles] = useState([]); // Track uploaded files
  
  // Analysis state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingEmail, setIsGeneratingEmail] = useState(false);
  const [parsedEntries, setParsedEntries] = useState([]); // All entries with region tag
  const [entryFlags, setEntryFlags] = useState({});
  const [approvedFlags, setApprovedFlags] = useState({});
  const [analysisResult, setAnalysisResult] = useState(null);
  const [emailCopied, setEmailCopied] = useState(false);
  const [reviewStep, setReviewStep] = useState("input");
  
  // Insights state
  const [selectedKPI, setSelectedKPI] = useState("");
  const [insightsStation, setInsightsStation] = useState("all");
  const [insightsData, setInsightsData] = useState(null);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [drillDownData, setDrillDownData] = useState(null);
  const [drillDownDialogOpen, setDrillDownDialogOpen] = useState(false);
  const [drillDownTitle, setDrillDownTitle] = useState("");
  
  // History state
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [selectedReview, setSelectedReview] = useState(null);
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);

  // Sunrise/Sunset Report state
  const [ssEntries, setSsEntries] = useState([]);
  const [ssInsightsData, setSsInsightsData] = useState(null);
  const [ssLoading, setSsLoading] = useState(false);
  const [ssStation, setSsStation] = useState("all");
  const [ssKPI, setSsKPI] = useState("all");
  const [ssFile, setSsFile] = useState(null);
  const [ssDrillDownData, setSsDrillDownData] = useState(null);
  const [ssDrillDownOpen, setSsDrillDownOpen] = useState(false);
  const [ssDrillDownTitle, setSsDrillDownTitle] = useState("");

  // Get available regions based on loaded data
  const availableRegions = useMemo(() => {
    const loadedRegions = [...new Set(parsedEntries.map(e => e._region).filter(Boolean))];
    if (loadedRegions.length === 0) {
      return [{ value: "all", label: "All Regions" }];
    }
    const regionOptions = [{ value: "all", label: "All Regions" }];
    loadedRegions.forEach(r => {
      const found = ALL_REGIONS.find(ar => ar.value === r);
      if (found) regionOptions.push(found);
    });
    return regionOptions;
  }, [parsedEntries]);

  // Filter entries by region first
  const regionFilteredEntries = useMemo(() => {
    if (region === "all") return parsedEntries;
    return parsedEntries.filter(e => e._region === region);
  }, [parsedEntries, region]);

  // Get unique stations from region-filtered entries
  const availableStations = useMemo(() => {
    const stations = [...new Set(regionFilteredEntries.map(e => e.station).filter(Boolean))];
    return stations.sort();
  }, [regionFilteredEntries]);

  // Get unique weeks from region-filtered entries
  const availableWeeks = useMemo(() => {
    const weeks = [...new Set(regionFilteredEntries.map(e => e.week).filter(Boolean))];
    return weeks.sort();
  }, [regionFilteredEntries]);

  // Final filtered entries (region + station + weeks)
  const filteredEntries = useMemo(() => {
    return regionFilteredEntries.filter(entry => {
      const stationMatch = selectedStation === "all" || entry.station === selectedStation;
      const weekMatch = selectedWeeks.length === 0 || selectedWeeks.includes(entry.week);
      return stationMatch && weekMatch;
    });
  }, [regionFilteredEntries, selectedStation, selectedWeeks]);

  // Insights filtered entries (region + insights station filter)
  const insightsFilteredEntries = useMemo(() => {
    if (!insightsStation || insightsStation === "all") return regionFilteredEntries;
    return regionFilteredEntries.filter(e => e.station === insightsStation);
  }, [regionFilteredEntries, insightsStation]);

  const approvedCount = useMemo(() => Object.values(approvedFlags).filter(Boolean).length, [approvedFlags]);
  const totalFlags = useMemo(() => Object.keys(approvedFlags).length, [approvedFlags]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [darkMode]);

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await axios.get(`${API}/ddr/history`);
      setHistory(res.data);
    } catch (e) {
      console.error("Failed to fetch history:", e);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  // Fetch insights when KPI or region or station changes
  const fetchInsights = useCallback(async (kpi, station) => {
    if (regionFilteredEntries.length === 0) return;
    
    setLoadingInsights(true);
    try {
      const res = await axios.post(`${API}/ddr/insights`, {
        entries: regionFilteredEntries,
        kpi_filter: kpi || null,
        station_filter: station || null
      });
      setInsightsData(res.data);
    } catch (err) {
      toast.error("Failed to load insights");
      console.error(err);
    } finally {
      setLoadingInsights(false);
    }
  }, [regionFilteredEntries]);

  useEffect(() => {
    if (activeTab === "insights" && regionFilteredEntries.length > 0) {
      fetchInsights(selectedKPI, insightsStation);
    }
  }, [activeTab, regionFilteredEntries, selectedKPI, insightsStation, fetchInsights]);

  // Reset station and week filters when region changes
  useEffect(() => {
    setSelectedStation("all");
    setSelectedWeeks([]);
    setInsightsStation("all");
    setSelectedKPI("");
  }, [region]);

  const getCol = (row, ...possibleNames) => {
    for (const name of possibleNames) {
      if (row[name] !== undefined && row[name] !== "") return String(row[name]);
      const key = Object.keys(row).find(k => k.toLowerCase().trim() === name.toLowerCase().trim());
      if (key && row[key] !== undefined && row[key] !== "") return String(row[key]);
    }
    return "";
  };

  const detectRegionFromFilename = (filename) => {
    const upper = filename.toUpperCase();
    if (upper.includes("SP") || upper.includes("SOUTH")) return "SP";
    if (upper.includes("NP") || upper.includes("NORTH")) return "NP";
    if (upper.includes("BC") || upper.includes("BRITISH")) return "BC";
    return null;
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const detectedReg = detectRegionFromFilename(file.name);
    
    if (!detectedReg) {
      toast.error("Could not detect region from filename. Please name file with SP, NP, or BC.");
      return;
    }
    
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
      
      const newEntries = jsonData.map(row => ({
        _region: detectedReg, // Tag with region
        date: getCol(row, "Date (MM-DD-YYYY)", "Date"),
        week: getCol(row, "Week", "Wk"),
        station: getCol(row, "Station", "Site"),
        shift: getCol(row, "Shift"),
        issue_category: getCol(row, "Issue Category", "Category"),
        issue_description: getCol(row, "Issue Description", "Description", "Issue"),
        kpi_impacted: getCol(
          row,
          "KPI Impacted",
          "KPI",
          "KPI Affected",
          "KPI Impacted 1",
          "KPI Impacted2"
        ),
        impact_units: getCol(row, "Impact Units", "Units"),
        impact_value: getCol(row, "Impact Value", "Value", "Impact"),
        root_cause: getCol(row, "Root Cause", "Cause"),
        evidence_link: getCol(row, "Evidence Link (Progression/VRID/Horasphere/Others)", "Evidence Link", "Evidence"),
        owner: getCol(row, "Owner", "Assigned To"),
        corrective_action: getCol(row, "Corrective Action", "Action", "Resolution"),
        eta: getCol(row, "ETA", "Due Date"),
        status: getCol(row, "Status"),
        notes: getCol(row, "Notes", "Comments"),
      })).filter(entry => entry.station.trim() !== "" || entry.issue_description.trim() !== "");

      const missingKpiCount = newEntries.filter(
        (entry) => !String(entry.kpi_impacted || "").trim()
      ).length;
      
      if (newEntries.length === 0) {
        toast.error("No valid entries found in Excel file");
        return;
      }
      
      // Check if this region's data already exists
      const existingWithoutThisRegion = parsedEntries.filter(e => e._region !== detectedReg);
      
      // Combine with existing data (replace same region, keep others)
      setParsedEntries([...existingWithoutThisRegion, ...newEntries]);
      setUploadedFiles(prev => {
        const filtered = prev.filter(f => f.region !== detectedReg);
        return [...filtered, { name: file.name, region: detectedReg, count: newEntries.length }];
      });
      
      setSelectedFile(file);
      setLastParseTimestamp(new Date());
      setReviewStep("input");
      setEntryFlags({});
      setApprovedFlags({});
      setAnalysisResult(null);
      
      // Auto-select the uploaded region
      setRegion(detectedReg);
      
      toast.success(`Loaded ${newEntries.length} entries for ${detectedReg} region`);
      if (missingKpiCount > 0) {
        toast.warning(
          `${missingKpiCount} entries are missing KPI Impacted values. You can still analyze, but KPI insights may be incomplete.`
        );
      }
    } catch (err) {
      toast.error("Failed to parse Excel file: " + err.message);
      console.error(err);
    }
  };

  const handlePasteAnalysis = async () => {
    if (!pasteData.trim()) {
      toast.error("Please paste DDR data first");
      return;
    }
    
    // For pasted data, require region selection first
    if (region === "all") {
      toast.error("Please select a specific region before pasting data");
      return;
    }
    
    try {
      const res = await axios.post(`${API}/ddr/parse-text`, { text: pasteData });
      const newEntries = res.data.entries.map(e => ({ ...e, _region: region }));
      
      // Replace data for this region
      const existingWithoutThisRegion = parsedEntries.filter(e => e._region !== region);
      setParsedEntries([...existingWithoutThisRegion, ...newEntries]);
      
      setSelectedStation("all");
      setSelectedWeeks([]);
      setEntryFlags({});
      setApprovedFlags({});
      setAnalysisResult(null);
      setReviewStep("input");
      setLastParseTimestamp(new Date());
      toast.success(`Parsed ${newEntries.length} entries for ${region} region`);
    } catch (err) {
      toast.error("Failed to parse pasted data");
      console.error(err);
    }
  };

  const clearAllData = () => {
    setParsedEntries([]);
    setUploadedFiles([]);
    setRegion("all");
    setSelectedStation("all");
    setSelectedWeeks([]);
    setEntryFlags({});
    setApprovedFlags({});
    setAnalysisResult(null);
    setReviewStep("input");
    setInsightsData(null);
    setSelectedKPI("");
    toast.success("All data cleared");
  };

  const analyzeFlags = () => {
    const flags = {};
    const approved = {};
    
    filteredEntries.forEach((entry, idx) => {
      const entryIdx = parsedEntries.indexOf(entry);
      const entryIssues = [];
      
      const descLower = (entry.issue_description || "").toLowerCase();
      if (['late', 'delay', 'arrived', 'arrival'].some(kw => descLower.includes(kw))) {
        if (!['planned', 'scheduled', 'expected'].some(kw => descLower.includes(kw))) {
          entryIssues.push({ type: "timestamp", message: "Planned vs. actual arrival timestamps not captured", severity: "warning" });
        }
      }
      
      if (!entry.status || ["", "N/A", "-", "None"].includes(entry.status.trim())) {
        entryIssues.push({ type: "status", message: "Status is missing", severity: "error" });
      }
      
      if (!entry.owner || ["", "N/A", "-", "None"].includes(entry.owner.trim())) {
        entryIssues.push({ type: "owner", message: "Owner field is blank", severity: "warning" });
      }
      
      if (!entry.corrective_action || ["", "N/A", "-", "None"].includes(entry.corrective_action.trim())) {
        entryIssues.push({ type: "corrective_action", message: "Corrective action field is blank", severity: "warning" });
      }
      
      const evidence = entry.evidence_link || "";
      const evidenceLower = evidence.toLowerCase();
      const hasStrongEvidence = ['vrid', 'bol', 'ticket', 'screenshot', 'photo'].some(kw => evidenceLower.includes(kw));
      
      if (!evidence || ["", "N/A", "-", "None"].includes(evidence.trim())) {
        entryIssues.push({ type: "evidence", message: "Evidence link missing (no VRID/BOL/ticket)", severity: "warning" });
      } else if (!hasStrongEvidence && ['email', 'verbal', 'tbd', 'pending'].some(kw => evidenceLower.includes(kw))) {
        entryIssues.push({ type: "evidence_weak", message: `Weak evidence: "${evidence.substring(0, 50)}" – consider adding VRID/BOL`, severity: "warning" });
      }
      
      const kpi = entry.kpi_impacted || "";
      const kpiLower = kpi.toLowerCase();
      
      if (['late truck', 'late trailer', 'late amz', 'late mc', 'late amazon'].some(kw => descLower.includes(kw))) {
        if (kpiLower.includes('sort cost') && !kpiLower.includes('edd') && !kpiLower.includes('on-time')) {
          entryIssues.push({ type: "kpi", message: `KPI is "${kpi}" but late freight typically impacts EDD/On-Time`, severity: "warning" });
        }
      }
      
      if (['label', 'scanner', 'sticker', 'barcode'].some(kw => descLower.includes(kw))) {
        if (!kpiLower.includes('miss') && !kpiLower.includes('sort')) {
          entryIssues.push({ type: "kpi", message: `KPI is "${kpi}" – label/scanner issues may be better tracked as Miss-Sorts`, severity: "warning" });
        }
      }
      
      if (entryIssues.length > 0) {
        flags[entryIdx] = entryIssues;
        entryIssues.forEach((issue, issueIdx) => {
          approved[`${entryIdx}-${issueIdx}`] = true;
        });
      }
    });
    
    setEntryFlags(flags);
    setApprovedFlags(approved);
    setReviewStep("review");
    toast.success(`Found ${Object.keys(flags).length} entries with observations`);
  };

  const toggleWeek = (week) => {
    setSelectedWeeks(prev => prev.includes(week) ? prev.filter(w => w !== week) : [...prev, week]);
  };

  const toggleFlagApproval = (entryIdx, flagIdx) => {
    const flagKey = `${entryIdx}-${flagIdx}`;
    setApprovedFlags(prev => ({ ...prev, [flagKey]: !prev[flagKey] }));
  };

  const approveAllFlags = () => {
    const newApproved = {};
    Object.keys(approvedFlags).forEach(key => { newApproved[key] = true; });
    setApprovedFlags(newApproved);
  };

  const rejectAllFlags = () => {
    const newApproved = {};
    Object.keys(approvedFlags).forEach(key => { newApproved[key] = false; });
    setApprovedFlags(newApproved);
  };

  const generateEmailFromApproved = async () => {
    if (region === "all") {
      toast.error("Please select a specific region for email generation");
      return;
    }
    
    const approvedEntries = [];
    Object.entries(entryFlags).forEach(([entryIdx, flags]) => {
      const idx = parseInt(entryIdx);
      const approvedFlagsForEntry = flags.filter((_, flagIdx) => approvedFlags[`${entryIdx}-${flagIdx}`]);
      if (approvedFlagsForEntry.length > 0) {
        approvedEntries.push({ entry: parsedEntries[idx], flags: approvedFlagsForEntry });
      }
    });
    
    if (approvedEntries.length === 0) {
      toast.error("No observations approved. Please approve at least one observation.");
      return;
    }
    
    setIsGeneratingEmail(true);
    
    try {
      const weekLabel = selectedWeeks.length > 0 ? selectedWeeks.join(", ") : "All Weeks";
      
      const res = await axios.post(`${API}/ddr/generate-email`, {
        region,
        week: weekLabel,
        approved_entries: approvedEntries.map(ae => ({
          ...ae.entry,
          approved_flags: ae.flags.map(f => f.message)
        }))
      });
      
      setAnalysisResult({
        region,
        week: weekLabel,
        total_entries: filteredEntries.length,
        approved_observations: approvedEntries.length,
        generated_email: res.data.email
      });
      
      setReviewStep("email");
      fetchHistory();
      toast.success("Email generated!");
    } catch (err) {
      toast.error(`Failed to generate email: ${err.response?.data?.detail || err.message}`);
    } finally {
      setIsGeneratingEmail(false);
    }
  };

  const copyEmail = async () => {
    if (!analysisResult?.generated_email) return;
    
    let emailText = analysisResult.generated_email;
    
    // Convert markdown bold **text** to HTML bold
    let htmlContent = emailText
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')  // Convert **bold** to <b>bold</b>
      .replace(/\n\n/g, '</p><p style="margin:0 0 12px 0;">')  // Double newlines = new paragraph
      .replace(/\n/g, '<br>')  // Single newlines = line break
      .replace(/•/g, '&bull;');  // Proper bullet character
    
    htmlContent = `<div style="font-family:Calibri,Arial,sans-serif;font-size:11pt;"><p style="margin:0 0 12px 0;">${htmlContent}</p></div>`;
    
    // Create a temporary container
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = htmlContent;
    tempDiv.style.position = 'fixed';
    tempDiv.style.left = '-9999px';
    tempDiv.style.whiteSpace = 'pre-wrap';
    document.body.appendChild(tempDiv);
    
    // Select and copy
    const range = document.createRange();
    range.selectNodeContents(tempDiv);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    
    try {
      document.execCommand('copy');
      setEmailCopied(true);
      toast.success("Email copied with formatting!");
    } catch (err) {
      // Fallback to plain text with Windows line breaks
      const plainText = emailText.replace(/\*\*/g, '').replace(/\n/g, '\r\n');
      navigator.clipboard.writeText(plainText);
      setEmailCopied(true);
      toast.success("Email copied to clipboard");
    }
    
    selection.removeAllRanges();
    document.body.removeChild(tempDiv);
    setTimeout(() => setEmailCopied(false), 2000);
  };

  const copyEmailPlainText = () => {
    if (!analysisResult?.generated_email) return;
    
    // Clean up markdown and use Windows line breaks for Word compatibility
    const plainText = analysisResult.generated_email
      .replace(/\*\*/g, '')  // Remove markdown bold markers
      .replace(/\n/g, '\r\n');  // Windows-style line breaks
    
    navigator.clipboard.writeText(plainText);
    setEmailCopied(true);
    toast.success("Email copied as plain text!");
    setTimeout(() => setEmailCopied(false), 2000);
  };

  const viewReviewDetail = async (reviewId) => {
    try {
      const res = await axios.get(`${API}/ddr/history/${reviewId}`);
      setSelectedReview(res.data);
      setReviewDialogOpen(true);
    } catch (err) {
      toast.error("Failed to load review details");
    }
  };

  const deleteReview = async (reviewId) => {
    try {
      await axios.delete(`${API}/ddr/history/${reviewId}`);
      toast.success("Review deleted");
      fetchHistory();
    } catch (err) {
      toast.error("Failed to delete review");
    }
  };

  const resetReview = () => {
    setReviewStep("input");
    setEntryFlags({});
    setApprovedFlags({});
    setAnalysisResult(null);
  };

  // Drill-down functions (use insightsFilteredEntries to respect station filter)
  const openDrillDown = (title, filterFn) => {
    const filtered = insightsFilteredEntries.filter(filterFn);
    setDrillDownTitle(title);
    setDrillDownData(filtered);
    setDrillDownDialogOpen(true);
  };

  const drillDownByKPI = (kpi) => openDrillDown(`${kpi} Entries`, e => e.kpi_impacted?.toUpperCase().includes(kpi.toUpperCase()));
  const drillDownByCategory = (category) => openDrillDown(`${category} Entries`, e => e.issue_category === category);
  const drillDownByStation = (station) => openDrillDown(`${station} Entries`, e => e.station === station);
  const drillDownByWeek = (week) => openDrillDown(`${week} Entries`, e => e.week === week);
  const drillDownByRootCause = (cause) => openDrillDown(`Root Cause: ${cause.substring(0, 30)}...`, e => e.root_cause === cause);

  // ==================== SUNRISE/SUNSET FUNCTIONS ====================
  
  const getSSCol = (row, ...possibleNames) => {
    for (const name of possibleNames) {
      if (row[name] !== undefined && row[name] !== "") return String(row[name]);
      const key = Object.keys(row).find(k => k.toLowerCase().trim() === name.toLowerCase().trim());
      if (key && row[key] !== undefined && row[key] !== "") return String(row[key]);
    }
    return "";
  };

  const handleSSFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      
      // Pick the sheet that best matches the Sunrise/Sunset schema.
      const expectedHeaders = [
        "date",
        "station",
        "total volume",
        "fda (prev day %)",
        "rdp (prev day %)",
        "edd (prev day %)",
        "total routes",
      ];
      const scoreSheet = (name) => {
        const ws = workbook.Sheets[name];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
        const header = (rows[0] || []).map((h) => String(h).toLowerCase().trim());
        let score = 0;
        expectedHeaders.forEach((h) => {
          if (header.includes(h)) score += 1;
        });
        // Prefer explicit sunrise-named tabs when scores tie.
        if (name.toLowerCase().includes("sunrise")) score += 0.5;
        return score;
      };
      const sheetName = workbook.SheetNames
        .map((name) => ({ name, score: scoreSheet(name) }))
        .sort((a, b) => b.score - a.score)[0]?.name || workbook.SheetNames[0];

      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
      
      const newEntries = jsonData.map(row => ({
        date: getSSCol(row, "Date"),
        station: getSSCol(row, "Station"),
        total_volume: getSSCol(row, "Total Volume"),
        amazon: getSSCol(row, "Amazon"),
        mtc: getSSCol(row, "MTC"),
        pur: getSSCol(row, "PUR"),
        fda: getSSCol(row, "FDA (Prev Day %)", "FDA"),
        rdp: getSSCol(row, "RDP (Prev Day %)", "RDP"),
        edd: getSSCol(row, "EDD (Prev Day %)", "EDD"),
        csat: getSSCol(row, "CSAT (Prev Day)", "CSAT"),
        total_routes: getSSCol(row, "Total Routes"),
        sorters: getSSCol(row, "Sorters"),
        route_risk: getSSCol(row, "Route Risk"),
        wave_0: getSSCol(row, "Wave 0"),
        wave_1: getSSCol(row, "Wave 1"),
        wave_2: getSSCol(row, "Wave 2"),
        wave_3: getSSCol(row, "Wave 3"),
        trailer_status: getSSCol(row, "Trailer Status"),
        mtc_truck_status: getSSCol(row, "MTC Truck Status"),
        notes: getSSCol(row, "Notes / Comments", "Notes"),
      })).filter(entry => entry.station.trim() !== "" || entry.date.trim() !== "");
      
      if (newEntries.length === 0) {
        toast.error("No valid entries found in file");
        return;
      }
      
      setSsEntries(newEntries);
      setSsFile(file.name);
      setSsStation("all");
      setSsKPI("all");
      setSsInsightsData(null);
      toast.success(`Loaded ${newEntries.length} entries from ${file.name} (${sheetName})`);
    } catch (err) {
      toast.error(`Failed to parse file: ${err.message}`);
    }
  };

  const generateSSInsights = async () => {
    if (ssEntries.length === 0) {
      toast.error("Please upload a Sunrise/Sunset report first");
      return;
    }
    
    setSsLoading(true);
    try {
      const res = await axios.post(`${API}/sunrise-sunset/insights`, {
        entries: ssEntries,
        station_filter: ssStation !== "all" ? ssStation : null,
        kpi_filter: ssKPI !== "all" ? ssKPI : null,
      });
      setSsInsightsData(res.data);
      toast.success("Insights generated!");
    } catch (err) {
      toast.error(`Failed to generate insights: ${err.message}`);
    } finally {
      setSsLoading(false);
    }
  };

  const openSSDrillDown = (title, filterFn) => {
    const filtered = ssEntries.filter(filterFn);
    setSsDrillDownTitle(title);
    setSsDrillDownData(filtered);
    setSsDrillDownOpen(true);
  };

  // Re-fetch insights when filters change
  useEffect(() => {
    if (ssEntries.length > 0 && ssInsightsData) {
      generateSSInsights();
    }
  }, [ssStation, ssKPI]);
  // ==================== END SUNRISE/SUNSET FUNCTIONS ====================

  const renderSidebar = () => (
    <aside className={`${sidebarOpen ? "w-64" : "w-0 overflow-hidden"} sidebar-transition bg-slate-900 text-white flex flex-col`}>
      <div className="p-6">
        <h1 className="font-heading text-xl font-bold tracking-tight">DDR Review</h1>
        <p className="text-slate-400 text-sm mt-1">Data Quality System</p>
      </div>
      
      <nav className="flex-1 px-4">
        <button data-testid="nav-review" onClick={() => setActiveTab("review")}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-left transition-colors ${activeTab === "review" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white hover:bg-slate-800/50"}`}>
          <FileSpreadsheet className="w-5 h-5" /><span>Review DDR</span>
        </button>
        <button data-testid="nav-insights" onClick={() => setActiveTab("insights")}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-left transition-colors mt-1 ${activeTab === "insights" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white hover:bg-slate-800/50"}`}>
          <BarChart3 className="w-5 h-5" /><span>Insights</span>
        </button>
        <button data-testid="nav-weekly-report" onClick={() => setActiveTab("weeklyReport")}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-left transition-colors mt-1 ${activeTab === "weeklyReport" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white hover:bg-slate-800/50"}`}>
          <ClipboardList className="w-5 h-5" /><span>Weekly Report</span>
        </button>
        <button data-testid="nav-sunrise" onClick={() => setActiveTab("sunrise")}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-left transition-colors mt-1 ${activeTab === "sunrise" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white hover:bg-slate-800/50"}`}>
          <Sunrise className="w-5 h-5" /><span>Sunrise/Sunset</span>
        </button>
        <button data-testid="nav-ampm" onClick={() => setActiveTab("ampm")}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-left transition-colors mt-1 ${activeTab === "ampm" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white hover:bg-slate-800/50"}`}>
          <Gauge className="w-5 h-5" /><span>AM/PM Report</span>
        </button>
        <button data-testid="nav-history" onClick={() => setActiveTab("history")}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-left transition-colors mt-1 ${activeTab === "history" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white hover:bg-slate-800/50"}`}>
          <History className="w-5 h-5" /><span>History</span>
        </button>
      </nav>
      
      <div className="p-4 border-t border-slate-800">
        <button data-testid="theme-toggle" onClick={() => setDarkMode(!darkMode)}
          className="w-full flex items-center gap-3 px-4 py-2 text-slate-400 hover:text-white transition-colors">
          {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          <span>{darkMode ? "Light Mode" : "Dark Mode"}</span>
        </button>
      </div>
    </aside>
  );

  const renderHeader = () => (
    <header className="h-16 border-b bg-card flex items-center px-6 gap-4">
      <button data-testid="sidebar-toggle" onClick={() => setSidebarOpen(!sidebarOpen)}
        className="p-2 hover:bg-muted rounded-sm transition-colors">
        {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>
      
      <div className="flex items-center gap-4 ml-auto">
        <Select value={region} onValueChange={setRegion}>
          <SelectTrigger data-testid="region-select" className="w-52">
            <SelectValue placeholder="Select Region" />
          </SelectTrigger>
          <SelectContent>
            {availableRegions.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label}
                {r.value !== "all" && parsedEntries.filter(e => e._region === r.value).length > 0 && (
                  <span className="ml-2 text-muted-foreground">
                    ({parsedEntries.filter(e => e._region === r.value).length})
                  </span>
                )}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </header>
  );

  const renderInputStep = () => (
    <div className="space-y-6">
      <Card className="border shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="font-heading text-lg">DDR Data Input</CardTitle>
              <CardDescription>Upload Excel files for each region (SP, NP, BC)</CardDescription>
            </div>
            {uploadedFiles.length > 0 && (
              <Button variant="outline" size="sm" onClick={clearAllData}>
                <Trash2 className="w-4 h-4 mr-2" />Clear All
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {/* Uploaded Files Summary */}
          {uploadedFiles.length > 0 && (
            <div className="mb-4 p-3 bg-muted rounded-sm">
              <p className="text-sm font-medium mb-2 flex items-center gap-2">
                <FolderOpen className="w-4 h-4" />
                Loaded Files ({uploadedFiles.length}/3 regions)
              </p>
              <div className="flex flex-wrap gap-2">
                {uploadedFiles.map(f => (
                  <Badge key={f.region} variant="secondary" className="gap-1">
                    {f.region}: {f.count} entries
                  </Badge>
                ))}
              </div>
            </div>
          )}
          
          <Tabs value={inputMethod} onValueChange={setInputMethod}>
            <TabsList className="mb-4">
              <TabsTrigger data-testid="tab-upload" value="upload" className="gap-2">
                <Upload className="w-4 h-4" />Upload Excel
              </TabsTrigger>
              <TabsTrigger data-testid="tab-paste" value="paste" className="gap-2">
                <ClipboardPaste className="w-4 h-4" />Paste Data
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="upload" className="space-y-4">
              <div className="border-2 border-dashed rounded-sm p-8 text-center hover:border-accent transition-colors">
                <input type="file" accept=".xlsx,.xls" onChange={handleFileUpload} className="hidden" id="file-upload" data-testid="file-input" />
                <label htmlFor="file-upload" className="cursor-pointer">
                  <FileSpreadsheet className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-sm text-muted-foreground">Click to upload (SP.xlsx, NP.xlsx, or BC.xlsx)</p>
                  <p className="text-xs text-muted-foreground mt-1">Upload multiple files to combine regions</p>
                </label>
              </div>
            </TabsContent>
            
            <TabsContent value="paste" className="space-y-4">
              {region === "all" && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-sm text-sm text-amber-800 dark:text-amber-200">
                  Please select a specific region from the dropdown above before pasting data.
                </div>
              )}
              <Textarea data-testid="paste-textarea" placeholder="Paste your DDR data here..." className="ddr-input-area min-h-[200px]" value={pasteData} onChange={(e) => setPasteData(e.target.value)} disabled={region === "all"} />
              <Button data-testid="parse-paste-btn" variant="secondary" onClick={handlePasteAnalysis} disabled={region === "all"}>Parse Pasted Data</Button>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
      
      {parsedEntries.length > 0 && (
        <Card className="border shadow-sm">
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="font-heading text-lg">Filter & Analyze</CardTitle>
                <CardDescription className="flex items-center gap-2 mt-1">
                  <span>{regionFilteredEntries.length} entries {region !== "all" ? `for ${region}` : "total"}</span>
                  {lastParseTimestamp && (
                    <>
                      <span className="text-muted-foreground">•</span>
                      <span className="flex items-center gap-1 text-xs">
                        <Clock className="w-3 h-3" />Last updated: {formatTimestamp(lastParseTimestamp)}
                      </span>
                    </>
                  )}
                </CardDescription>
              </div>
              <Badge variant="secondary">{filteredEntries.length} entries selected</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Select Weeks (multi-select)</label>
              <div className="flex flex-wrap gap-2 p-3 border rounded-sm bg-muted/30 max-h-32 overflow-y-auto">
                {availableWeeks.length > 0 ? availableWeeks.map(week => (
                  <Badge key={week} variant={selectedWeeks.includes(week) ? "default" : "outline"} className="cursor-pointer hover:bg-accent/80 transition-colors" onClick={() => toggleWeek(week)}>
                    {selectedWeeks.includes(week) && <Check className="w-3 h-3 mr-1" />}{week}
                  </Badge>
                )) : <span className="text-sm text-muted-foreground">No weeks found for selected region</span>}
              </div>
            </div>
            
            <div>
              <label className="text-sm font-medium mb-2 block">Filter by Station</label>
              <Select value={selectedStation} onValueChange={setSelectedStation}>
                <SelectTrigger data-testid="station-select" className="w-full">
                  <SelectValue placeholder="All Stations" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Stations ({availableStations.length})</SelectItem>
                  {availableStations.map(station => (
                    <SelectItem key={station} value={station}>{station} ({regionFilteredEntries.filter(e => e.station === station).length})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex items-center justify-between pt-2">
              <p className="text-sm text-muted-foreground">Ready to analyze {filteredEntries.length} entries</p>
              <Button data-testid="analyze-btn" onClick={analyzeFlags} disabled={filteredEntries.length === 0 || region === "all"} className="bg-slate-900 hover:bg-slate-800 text-white rounded-none">
                <Filter className="w-4 h-4 mr-2" />Analyze & Review
              </Button>
            </div>
            {region === "all" && filteredEntries.length > 0 && (
              <p className="text-sm text-amber-600">Select a specific region to analyze</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );

  const renderReviewStep = () => (
    <div className="space-y-4">
      <Card className="border shadow-sm">
        <CardContent className="py-4">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <Button variant="outline" size="sm" onClick={resetReview}><RotateCcw className="w-4 h-4 mr-2" />Back</Button>
              <Separator orientation="vertical" className="h-6" />
              <Badge variant="secondary">{region}</Badge>
              <div className="text-sm">
                <span className="font-medium">{Object.keys(entryFlags).length}</span> entries with observations
                <span className="mx-2">•</span>
                <span className="font-medium text-green-600">{approvedCount}</span> / {totalFlags} approved
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={approveAllFlags}><CheckCircle2 className="w-4 h-4 mr-1" />Approve All</Button>
              <Button variant="outline" size="sm" onClick={rejectAllFlags}><XCircle className="w-4 h-4 mr-1" />Reject All</Button>
              <Button data-testid="generate-email-btn" onClick={generateEmailFromApproved} disabled={isGeneratingEmail || approvedCount === 0} className="bg-slate-900 hover:bg-slate-800 text-white rounded-none">
                {isGeneratingEmail ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Generating...</> : <><Send className="w-4 h-4 mr-2" />Generate Email ({approvedCount})</>}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
      
      <Card className="border shadow-sm">
        <CardContent className="p-0">
          <ScrollArea className="h-[calc(100vh-300px)]">
            <Table>
              <TableHeader className="sticky top-0 bg-card z-10">
                <TableRow>
                  <TableHead className="w-28">Date</TableHead>
                  <TableHead className="w-20">Station</TableHead>
                  <TableHead className="w-20">Week</TableHead>
                  <TableHead>Issue Description</TableHead>
                  <TableHead className="w-28">KPI</TableHead>
                  <TableHead className="w-20">Status</TableHead>
                  <TableHead className="w-64">Observations</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEntries.map((entry, idx) => {
                  const entryIdx = parsedEntries.indexOf(entry);
                  const flags = entryFlags[entryIdx] || [];
                  const hasFlags = flags.length > 0;
                  return (
                    <TableRow key={idx} className={hasFlags ? "bg-amber-50/50 dark:bg-amber-950/20" : ""}>
                      <TableCell className="font-mono text-xs">{formatDate(entry.date)}</TableCell>
                      <TableCell><Badge variant="outline" className="text-xs">{entry.station}</Badge></TableCell>
                      <TableCell className="text-xs text-muted-foreground">{entry.week}</TableCell>
                      <TableCell className="max-w-xs"><p className="text-sm truncate" title={entry.issue_description}>{entry.issue_description?.substring(0, 80)}{entry.issue_description?.length > 80 ? "..." : ""}</p></TableCell>
                      <TableCell className="text-xs">{entry.kpi_impacted}</TableCell>
                      <TableCell>{entry.status ? <Badge variant="secondary" className="text-xs">{entry.status}</Badge> : <Badge variant="destructive" className="text-xs">Missing</Badge>}</TableCell>
                      <TableCell>
                        {hasFlags ? (
                          <div className="space-y-1">
                            {flags.map((flag, flagIdx) => {
                              const flagKey = `${entryIdx}-${flagIdx}`;
                              const isApproved = approvedFlags[flagKey];
                              return (
                                <div key={flagIdx} className={`flex items-start gap-2 p-1.5 rounded text-xs cursor-pointer transition-colors ${isApproved ? "bg-green-100 dark:bg-green-900/30 border-l-2 border-green-500" : "bg-slate-100 dark:bg-slate-800 border-l-2 border-slate-300 opacity-60"}`} onClick={() => toggleFlagApproval(entryIdx, flagIdx)}>
                                  <div className="mt-0.5">{isApproved ? <CheckCircle2 className="w-3 h-3 text-green-600" /> : <XCircle className="w-3 h-3 text-slate-400" />}</div>
                                  <span className={isApproved ? "" : "line-through"}>{flag.message}</span>
                                </div>
                              );
                            })}
                          </div>
                        ) : <span className="text-xs text-green-600 flex items-center gap-1"><Check className="w-3 h-3" /> Complete</span>}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );

  const renderEmailStep = () => (
    <div className="space-y-4">
      <Card className="border shadow-sm">
        <CardContent className="py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="outline" size="sm" onClick={() => setReviewStep("review")}><RotateCcw className="w-4 h-4 mr-2" />Back</Button>
              <Separator orientation="vertical" className="h-6" />
              <Badge variant="secondary">{region}</Badge>
              <span className="text-sm">{analysisResult?.week} • {analysisResult?.approved_observations} observations</span>
            </div>
            <div className="flex items-center gap-2">
              <Button data-testid="copy-email-plain-btn" variant="outline" size="sm" onClick={copyEmailPlainText} className="rounded-none">
                {emailCopied ? <><Check className="w-4 h-4 mr-2" />Copied</> : <><Copy className="w-4 h-4 mr-2" />Copy (Plain)</>}
              </Button>
              <Button data-testid="copy-email-btn" variant="default" onClick={copyEmail} className="rounded-none">
                {emailCopied ? <><Check className="w-4 h-4 mr-2" />Copied</> : <><Copy className="w-4 h-4 mr-2" />Copy (Rich)</>}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
      
      <Card className="border shadow-sm">
        <CardHeader className="pb-4"><CardTitle className="font-heading text-lg">Generated Email</CardTitle></CardHeader>
        <CardContent>
          <div className="email-paper rounded-sm p-6">
            <div className="border-b pb-4 mb-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wider">To</p>
              <p className="text-sm font-medium">ROM - {region} Region</p>
              <p className="text-xs text-muted-foreground uppercase tracking-wider mt-3">Subject</p>
              <p className="text-sm font-medium">DDR Data Quality Review - {analysisResult?.week} ({region})</p>
            </div>
            <ScrollArea className="h-[400px]">
              <div className="email-preview text-sm whitespace-pre-wrap">{analysisResult?.generated_email}</div>
            </ScrollArea>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const renderReviewTab = () => (
    <div className="p-6">
      {reviewStep === "input" && renderInputStep()}
      {reviewStep === "review" && renderReviewStep()}
      {reviewStep === "email" && renderEmailStep()}
    </div>
  );

  const renderDrillDownDialog = () => (
    <Dialog open={drillDownDialogOpen} onOpenChange={setDrillDownDialogOpen}>
      <DialogContent className="max-w-5xl max-h-[85vh]">
        <DialogHeader>
          <DialogTitle className="font-heading flex items-center gap-2">
            <ArrowLeft className="w-4 h-4 cursor-pointer hover:text-accent" onClick={() => setDrillDownDialogOpen(false)} />
            {drillDownTitle}
          </DialogTitle>
          <DialogDescription>{drillDownData?.length || 0} entries found</DialogDescription>
        </DialogHeader>
        <ScrollArea className="h-[60vh]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-28">Date</TableHead>
                <TableHead className="w-20">Station</TableHead>
                <TableHead className="w-16">Week</TableHead>
                <TableHead>Issue Description</TableHead>
                <TableHead className="w-24">KPI</TableHead>
                <TableHead className="w-20">Impact</TableHead>
                <TableHead className="w-24">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {drillDownData?.map((entry, idx) => (
                <TableRow key={idx}>
                  <TableCell className="font-mono text-xs">{formatDate(entry.date)}</TableCell>
                  <TableCell><Badge variant="outline" className="text-xs">{entry.station}</Badge></TableCell>
                  <TableCell className="text-xs">{entry.week}</TableCell>
                  <TableCell className="max-w-md"><p className="text-sm">{entry.issue_description?.substring(0, 100)}{entry.issue_description?.length > 100 ? "..." : ""}</p></TableCell>
                  <TableCell className="text-xs">{entry.kpi_impacted}</TableCell>
                  <TableCell className="text-xs font-mono">{entry.impact_value} {entry.impact_units}</TableCell>
                  <TableCell>{entry.status ? <Badge variant="secondary" className="text-xs">{entry.status}</Badge> : <Badge variant="destructive" className="text-xs">Missing</Badge>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );

  const renderInsightsTab = () => (
    <div className="p-6 space-y-6">
      {renderDrillDownDialog()}
      
      {parsedEntries.length === 0 ? (
        <Card className="border shadow-sm">
          <CardContent className="py-12 text-center">
            <BarChart3 className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="font-heading text-lg mb-2">No Data Loaded</h3>
            <p className="text-muted-foreground mb-4">Upload DDR data in the Review tab first</p>
            <Button onClick={() => setActiveTab("review")}>Go to Review DDR</Button>
          </CardContent>
        </Card>
      ) : regionFilteredEntries.length === 0 ? (
        <Card className="border shadow-sm">
          <CardContent className="py-12 text-center">
            <BarChart3 className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="font-heading text-lg mb-2">No Data for Selected Region</h3>
            <p className="text-muted-foreground mb-4">Select a region with loaded data or upload data for this region</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="border shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="font-heading text-lg flex items-center gap-2">
                <Target className="w-5 h-5" />
                KPI Deviation Analysis 
                {region !== "all" && <Badge variant="secondary">{region}</Badge>}
                {insightsStation && insightsStation !== "all" && <Badge variant="outline">{insightsStation}</Badge>}
              </CardTitle>
              <CardDescription>Select a KPI to see what's contributing most. Click any chart item to drill down.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4 flex-wrap">
                <Select value={insightsStation || "all"} onValueChange={(val) => setInsightsStation(val === "all" ? "" : val)}>
                  <SelectTrigger data-testid="insights-station-select" className="w-48">
                    <Building2 className="w-4 h-4 mr-2 text-muted-foreground" />
                    <SelectValue placeholder="Select Station" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Stations</SelectItem>
                    {insightsData?.available_stations?.map(station => (
                      <SelectItem key={station} value={station}>{station}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={selectedKPI || "all"} onValueChange={(val) => setSelectedKPI(val === "all" ? "" : val)}>
                  <SelectTrigger data-testid="kpi-select" className="w-64">
                    <SelectValue placeholder="Select KPI to analyze" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All KPIs (Overview)</SelectItem>
                    {insightsData?.available_kpis?.map(kpi => (
                      <SelectItem key={kpi} value={kpi}>{kpi}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {loadingInsights && <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />}
                {lastParseTimestamp && (
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="w-3 h-3" />Data from: {formatTimestamp(lastParseTimestamp)}
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          {insightsData?.summary && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card className="border shadow-sm">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Total Entries</p>
                      <p className="text-3xl font-heading font-bold">{insightsData.summary.total_entries}</p>
                    </div>
                    <FileText className="w-8 h-8 text-muted-foreground" />
                  </div>
                </CardContent>
              </Card>
              <Card className="border shadow-sm">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Stations</p>
                      <p className="text-3xl font-heading font-bold">{insightsData.summary.total_stations}</p>
                    </div>
                    <Building2 className="w-8 h-8 text-muted-foreground" />
                  </div>
                </CardContent>
              </Card>
              <Card className="border shadow-sm">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">KPIs Tracked</p>
                      <p className="text-3xl font-heading font-bold">{Object.keys(insightsData.summary.kpi_distribution || {}).length}</p>
                    </div>
                    <PieChart className="w-8 h-8 text-muted-foreground" />
                  </div>
                </CardContent>
              </Card>
              <Card className="border shadow-sm">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Date Range</p>
                      <p className="text-sm font-heading font-bold">{formatDate(insightsData.summary.date_range?.start)}</p>
                      <p className="text-xs text-muted-foreground">to {formatDate(insightsData.summary.date_range?.end)}</p>
                    </div>
                    <TrendingUp className="w-8 h-8 text-muted-foreground" />
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {!selectedKPI && insightsData?.summary?.kpi_distribution && (
            <Card className="border shadow-sm">
              <CardHeader className="pb-4">
                <CardTitle className="font-heading text-lg">KPI Distribution</CardTitle>
                <CardDescription>Click to drill down into specific KPI data</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {Object.entries(insightsData.summary.kpi_distribution).sort(([,a], [,b]) => b - a).map(([kpi, count]) => {
                    const percentage = Math.round((count / insightsData.summary.total_entries) * 100);
                    return (
                      <div key={kpi} className="space-y-2 cursor-pointer hover:bg-muted/50 p-2 rounded-sm transition-colors" onClick={() => drillDownByKPI(kpi)}>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium hover:text-accent flex items-center gap-1">{kpi}<ExternalLink className="w-3 h-3 opacity-50" /></span>
                          <div className="flex items-center gap-2">
                            <span className="text-sm text-muted-foreground">{count} entries</span>
                            <Badge variant="secondary">{percentage}%</Badge>
                          </div>
                        </div>
                        <Progress value={percentage} className="h-2" />
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {selectedKPI && insightsData?.insights && (
            <>
              <Card className="border shadow-sm bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Total {selectedKPI} Deviations</p>
                      <p className="text-4xl font-heading font-bold">{insightsData.insights.total_entries}</p>
                      <p className="text-sm text-muted-foreground mt-1">
                        Impact: <span className="font-semibold text-foreground">{insightsData.insights.total_impact.toLocaleString()} {insightsData.insights.impact_unit}</span>
                      </p>
                    </div>
                    <Badge variant="destructive" className="text-lg px-4 py-1">{selectedKPI}</Badge>
                  </div>
                </CardContent>
              </Card>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="border shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="font-heading text-lg flex items-center gap-2">
                      <TrendingDown className="w-5 h-5 text-red-500" />Top Contributors
                    </CardTitle>
                    <CardDescription>Click to view entries</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {insightsData.insights.top_contributors.slice(0, 6).map((c, idx) => (
                        <div key={idx} className="p-4 border rounded-sm hover:bg-muted/50 cursor-pointer" onClick={() => drillDownByCategory(c.category)}>
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs flex items-center justify-center font-bold">{idx + 1}</span>
                              <span className="font-medium flex items-center gap-1">{c.category}<ExternalLink className="w-3 h-3 opacity-50" /></span>
                            </div>
                            <Badge variant={idx === 0 ? "destructive" : "secondary"}>{c.percentage}%</Badge>
                          </div>
                          <div className="ml-8">
                            <p className="text-sm text-muted-foreground">{c.count} entries • {c.total_impact.toLocaleString()} {c.impact_unit}</p>
                            <div className="flex flex-wrap gap-1 mt-2">
                              {c.stations.slice(0, 4).map(s => <Badge key={s} variant="outline" className="text-xs">{s}</Badge>)}
                            </div>
                          </div>
                          <Progress value={c.percentage} className="h-1.5 mt-3" />
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="font-heading text-lg flex items-center gap-2"><Building2 className="w-5 h-5" />Station Breakdown</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {insightsData.insights.station_breakdown.slice(0, 8).map((s, idx) => {
                        const pct = Math.round((s.count / insightsData.insights.station_breakdown[0]?.count) * 100);
                        return (
                          <div key={idx} className="space-y-1 cursor-pointer hover:bg-muted/50 p-2 rounded-sm" onClick={() => drillDownByStation(s.station)}>
                            <div className="flex items-center justify-between">
                              <span className="font-medium flex items-center gap-1">{s.station}<ExternalLink className="w-3 h-3 opacity-50" /></span>
                              <span className="text-sm">{s.count} • {s.total_impact.toLocaleString()}</span>
                            </div>
                            <Progress value={pct} className="h-2" />
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm">
                  <CardHeader className="pb-4"><CardTitle className="font-heading text-lg flex items-center gap-2"><TrendingUp className="w-5 h-5" />Trend by Week</CardTitle></CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {Object.entries(insightsData.insights.trend_by_week).sort(([a], [b]) => a.localeCompare(b)).map(([week, count]) => {
                        const max = Math.max(...Object.values(insightsData.insights.trend_by_week));
                        return (
                          <div key={week} className="flex items-center gap-4 cursor-pointer hover:bg-muted/50 p-1 rounded-sm" onClick={() => drillDownByWeek(week)}>
                            <span className="w-16 text-sm font-mono flex items-center gap-1">{week}<ExternalLink className="w-3 h-3 opacity-50" /></span>
                            <div className="flex-1"><Progress value={(count / max) * 100} className="h-4" /></div>
                            <span className="w-12 text-sm text-right font-medium">{count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm">
                  <CardHeader className="pb-4"><CardTitle className="font-heading text-lg flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-amber-500" />Root Causes</CardTitle></CardHeader>
                  <CardContent>
                    {insightsData.insights.root_causes.length === 0 ? (
                      <p className="text-muted-foreground text-center py-4">No root causes specified</p>
                    ) : (
                      <div className="space-y-2">
                        {insightsData.insights.root_causes.slice(0, 8).map((rc, idx) => (
                          <div key={idx} className="flex items-center justify-between p-2 rounded-sm hover:bg-muted/50 cursor-pointer" onClick={() => drillDownByRootCause(rc.cause)}>
                            <span className="text-sm truncate max-w-[80%] flex items-center gap-1">{rc.cause}<ExternalLink className="w-3 h-3 opacity-50" /></span>
                            <Badge variant="secondary">{rc.count}</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );

  const renderHistoryTab = () => (
    <div className="p-6">
      <Card className="border shadow-sm">
        <CardHeader className="pb-4">
          <CardTitle className="font-heading text-lg">Review History</CardTitle>
          <CardDescription>Past DDR analyses and generated emails</CardDescription>
        </CardHeader>
        <CardContent>
          {loadingHistory ? (
            <div className="flex items-center justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : history.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">No reviews yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Region</TableHead>
                  <TableHead>Week</TableHead>
                  <TableHead>Entries</TableHead>
                  <TableHead>Flags</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell><Badge variant="outline">{item.region}</Badge></TableCell>
                    <TableCell className="font-mono text-sm">{item.week}</TableCell>
                    <TableCell>{item.total_entries}</TableCell>
                    <TableCell><Badge variant={item.total_flags > 0 ? "destructive" : "secondary"}>{item.total_flags}</Badge></TableCell>
                    <TableCell className="text-muted-foreground text-sm">{formatDate(item.timestamp?.split('T')[0])}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button variant="ghost" size="sm" onClick={() => viewReviewDetail(item.id)}><Eye className="w-4 h-4" /></Button>
                        <Button variant="ghost" size="sm" onClick={() => deleteReview(item.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      <Dialog open={reviewDialogOpen} onOpenChange={setReviewDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="font-heading">Review Details - {selectedReview?.region} {selectedReview?.week}</DialogTitle></DialogHeader>
          {selectedReview && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-muted p-3 rounded-sm"><p className="text-xs text-muted-foreground uppercase">Region</p><p className="font-medium">{selectedReview.region}</p></div>
                <div className="bg-muted p-3 rounded-sm"><p className="text-xs text-muted-foreground uppercase">Week</p><p className="font-medium">{selectedReview.week}</p></div>
                <div className="bg-muted p-3 rounded-sm"><p className="text-xs text-muted-foreground uppercase">Total Entries</p><p className="font-medium">{selectedReview.total_entries}</p></div>
              </div>
              <Separator />
              <div>
                <h4 className="font-medium mb-2">Generated Email</h4>
                <div className="email-paper rounded-sm p-4"><pre className="text-sm whitespace-pre-wrap font-sans">{selectedReview.generated_email}</pre></div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );

  // ==================== SUNRISE/SUNSET TAB ====================
  const renderSunriseSunsetTab = () => (
    <div className="p-6 space-y-6">
      {/* Drill Down Dialog */}
      <Dialog open={ssDrillDownOpen} onOpenChange={setSsDrillDownOpen}>
        <DialogContent className="max-w-5xl max-h-[85vh]">
          <DialogHeader>
            <DialogTitle className="font-heading flex items-center gap-2">
              <ArrowLeft className="w-4 h-4 cursor-pointer hover:text-accent" onClick={() => setSsDrillDownOpen(false)} />
              {ssDrillDownTitle}
            </DialogTitle>
            <DialogDescription>{ssDrillDownData?.length || 0} entries found</DialogDescription>
          </DialogHeader>
          <ScrollArea className="h-[60vh]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-28">Date</TableHead>
                  <TableHead className="w-20">Station</TableHead>
                  <TableHead>Volume</TableHead>
                  <TableHead>FDA</TableHead>
                  <TableHead>RDP</TableHead>
                  <TableHead>EDD</TableHead>
                  <TableHead>CSAT</TableHead>
                  <TableHead className="max-w-xs">Notes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ssDrillDownData?.map((entry, idx) => (
                  <TableRow key={idx}>
                    <TableCell className="font-mono text-xs">{formatDate(entry.date)}</TableCell>
                    <TableCell><Badge variant="outline" className="text-xs">{entry.station}</Badge></TableCell>
                    <TableCell className="text-xs font-mono">{entry.total_volume}</TableCell>
                    <TableCell className="text-xs">{entry.fda}</TableCell>
                    <TableCell className="text-xs">{entry.rdp}</TableCell>
                    <TableCell className="text-xs">{entry.edd}</TableCell>
                    <TableCell className="text-xs">{entry.csat}</TableCell>
                    <TableCell className="max-w-xs text-xs truncate" title={entry.notes}>{entry.notes?.substring(0, 60)}{entry.notes?.length > 60 ? "..." : ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* Upload Section */}
      <Card className="border shadow-sm">
        <CardHeader className="pb-4">
          <CardTitle className="font-heading text-lg flex items-center gap-2">
            <Sunrise className="w-5 h-5" />
            Sunrise/Sunset Report Analysis
          </CardTitle>
          <CardDescription>Upload your daily station tracker to generate operational insights</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex-1 min-w-64">
              <label className="flex flex-col items-center justify-center w-full h-24 border-2 border-dashed rounded-lg cursor-pointer bg-muted/50 hover:bg-muted transition-colors">
                <div className="flex flex-col items-center justify-center">
                  <Upload className="w-6 h-6 text-muted-foreground mb-1" />
                  <p className="text-sm text-muted-foreground">{ssFile || "Upload Daily Tracker (.xlsx)"}</p>
                </div>
                <input type="file" className="hidden" accept=".xlsx,.xls" onChange={handleSSFileUpload} />
              </label>
            </div>
            
            {ssEntries.length > 0 && (
              <>
                <Select value={ssStation} onValueChange={setSsStation}>
                  <SelectTrigger data-testid="ss-station-select" className="w-48">
                    <Building2 className="w-4 h-4 mr-2 text-muted-foreground" />
                    <SelectValue placeholder="Station" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Stations</SelectItem>
                    {ssInsightsData?.available_stations?.map(s => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    )) || [...new Set(ssEntries.map(e => e.station).filter(Boolean))].sort().map(s => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                
                <Select value={ssKPI} onValueChange={setSsKPI}>
                  <SelectTrigger data-testid="ss-kpi-select" className="w-40">
                    <Target className="w-4 h-4 mr-2 text-muted-foreground" />
                    <SelectValue placeholder="KPI" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All KPIs</SelectItem>
                    <SelectItem value="FDA">FDA</SelectItem>
                    <SelectItem value="RDP">RDP</SelectItem>
                    <SelectItem value="EDD">EDD</SelectItem>
                    <SelectItem value="CSAT">CSAT</SelectItem>
                  </SelectContent>
                </Select>
                
                <Button data-testid="ss-generate-btn" onClick={generateSSInsights} disabled={ssLoading}>
                  {ssLoading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Analyzing...</> : <><Activity className="w-4 h-4 mr-2" />Generate Insights</>}
                </Button>
              </>
            )}
          </div>
          
          {ssEntries.length > 0 && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <CheckCircle2 className="w-4 h-4 text-green-500" />
              <span>{ssEntries.length} entries loaded from {ssFile}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Insights Display */}
      {ssInsightsData && (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <Card className="border shadow-sm">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Total Entries</p>
                    <p className="text-2xl font-heading font-bold">{ssInsightsData.summary.total_entries}</p>
                  </div>
                  <FileText className="w-6 h-6 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
            <Card className="border shadow-sm">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Stations</p>
                    <p className="text-2xl font-heading font-bold">{ssInsightsData.summary.total_stations}</p>
                  </div>
                  <Building2 className="w-6 h-6 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
            <Card className="border shadow-sm">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Total Volume</p>
                    <p className="text-2xl font-heading font-bold">{(ssInsightsData.summary.total_volume || 0).toLocaleString()}</p>
                  </div>
                  <Truck className="w-6 h-6 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
            <Card className="border shadow-sm">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Avg Sorters</p>
                    <p className="text-2xl font-heading font-bold">{ssInsightsData.summary.avg_sorters}</p>
                  </div>
                  <Users className="w-6 h-6 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
            <Card className="border shadow-sm">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Date Range</p>
                    <p className="text-sm font-heading font-bold">{formatDate(ssInsightsData.date_range?.start)}</p>
                    <p className="text-xs text-muted-foreground">to {formatDate(ssInsightsData.date_range?.end)}</p>
                  </div>
                  <Calendar className="w-6 h-6 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* KPI Averages */}
          <Card className="border shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="font-heading text-lg flex items-center gap-2">
                <Target className="w-5 h-5" />
                KPI Performance
                {ssStation !== "all" && <Badge variant="outline">{ssStation}</Badge>}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {["FDA", "RDP", "EDD", "CSAT"].map(kpi => {
                  const val = ssInsightsData.summary.kpi_averages?.[kpi];
                  const isLow = val !== null && val < 95;
                  return (
                    <div key={kpi} className={`p-4 rounded-lg border ${isLow ? "border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950" : "border-green-300 bg-green-50 dark:border-green-800 dark:bg-green-950"}`}>
                      <p className="text-sm font-medium text-muted-foreground">{kpi}</p>
                      <p className={`text-3xl font-bold ${isLow ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400"}`}>
                        {val !== null ? `${val}%` : "N/A"}
                      </p>
                      {isLow && <p className="text-xs text-red-600 dark:text-red-400 mt-1">Below target</p>}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* KPI Trends */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {["FDA", "RDP", "EDD", "CSAT"].map(kpi => {
              const trend = ssInsightsData.kpi_trends?.[kpi] || [];
              if (trend.length === 0) return null;
              return (
                <Card key={kpi} className="border shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle className="font-heading text-base flex items-center gap-2">
                      <Activity className="w-4 h-4" />
                      {kpi} Trend
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {trend.slice(-10).map((point, idx) => {
                        const isLow = point.value < 95;
                        return (
                          <div key={idx} className="flex items-center justify-between p-2 rounded hover:bg-muted cursor-pointer" onClick={() => openSSDrillDown(`${kpi} on ${point.date}`, e => e.date === point.date)}>
                            <span className="text-sm font-mono">{formatDate(point.date)}</span>
                            <Badge variant={isLow ? "destructive" : "secondary"}>{point.value}%</Badge>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Station Performance */}
          <Card className="border shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="font-heading text-lg flex items-center gap-2">
                <Building2 className="w-5 h-5" />
                Station Performance
              </CardTitle>
              <CardDescription>Click on a station to drill down into its data</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Station</TableHead>
                    <TableHead>Entries</TableHead>
                    <TableHead>Avg Volume</TableHead>
                    <TableHead>FDA</TableHead>
                    <TableHead>RDP</TableHead>
                    <TableHead>EDD</TableHead>
                    <TableHead>CSAT</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ssInsightsData.station_performance?.map((station, idx) => (
                    <TableRow key={idx} className="cursor-pointer hover:bg-muted/50" onClick={() => openSSDrillDown(`${station.station} Entries`, e => e.station === station.station)}>
                      <TableCell><Badge variant="outline" className="text-xs">{station.station}</Badge></TableCell>
                      <TableCell>{station.entries}</TableCell>
                      <TableCell className="font-mono">{(station.avg_volume || 0).toLocaleString()}</TableCell>
                      <TableCell className={station.avg_fda < 95 ? "text-red-600 font-medium" : ""}>{station.avg_fda !== null ? `${station.avg_fda}%` : "-"}</TableCell>
                      <TableCell className={station.avg_rdp < 95 ? "text-red-600 font-medium" : ""}>{station.avg_rdp !== null ? `${station.avg_rdp}%` : "-"}</TableCell>
                      <TableCell className={station.avg_edd < 95 ? "text-red-600 font-medium" : ""}>{station.avg_edd !== null ? `${station.avg_edd}%` : "-"}</TableCell>
                      <TableCell>{station.avg_csat !== null ? station.avg_csat : "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Alerts */}
          {ssInsightsData.alerts?.length > 0 && (
            <Card className="border shadow-sm border-amber-300 dark:border-amber-800">
              <CardHeader className="pb-4">
                <CardTitle className="font-heading text-lg flex items-center gap-2 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="w-5 h-5" />
                  Operational Alerts ({ssInsightsData.alerts.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-64">
                  <div className="space-y-2">
                    {ssInsightsData.alerts.slice(0, 20).map((alert, idx) => (
                      <div key={idx} className={`p-3 rounded-lg border cursor-pointer hover:bg-muted/50 ${alert.severity === "high" ? "border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950" : "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950"}`}
                        onClick={() => openSSDrillDown(`${alert.station} on ${alert.date}`, e => e.station === alert.station && e.date === alert.date)}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-xs">{alert.station}</Badge>
                            <span className="text-xs text-muted-foreground font-mono">{formatDate(alert.date)}</span>
                          </div>
                          <Badge variant={alert.severity === "high" ? "destructive" : "secondary"} className="text-xs">{alert.type}</Badge>
                        </div>
                        <p className="text-sm mt-1">{alert.message}</p>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Empty State */}
      {ssEntries.length === 0 && (
        <Card className="border shadow-sm">
          <CardContent className="py-12 text-center">
            <Sunrise className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="font-heading text-lg mb-2">Upload Daily Tracker</h3>
            <p className="text-muted-foreground mb-4">Upload your BC Stations Daily Tracker Excel file to analyze operational metrics</p>
          </CardContent>
        </Card>
      )}
    </div>
  );

  return (
    <TooltipProvider>
      <div className={`App flex h-screen overflow-hidden ${darkMode ? "dark" : ""}`}>
        <Toaster position="top-right" richColors />
        {renderSidebar()}
        <div className="flex-1 flex flex-col overflow-hidden">
          {renderHeader()}
          <main className="flex-1 overflow-y-auto bg-background">
            {activeTab === "review" && renderReviewTab()}
            {activeTab === "insights" && renderInsightsTab()}
            {activeTab === "weeklyReport" && <WeeklyDDRReport ddrEntries={parsedEntries} onClose={() => setActiveTab("review")} />}
            {activeTab === "sunrise" && renderSunriseSunsetTab()}
            {activeTab === "ampm" && <AMPMDashboard />}
            {activeTab === "history" && renderHistoryTab()}
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}

export default App;
