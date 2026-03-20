 "use client";
import { useState, useMemo, useRef } from "react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import {
  FileText, Download, Copy, Check, Calendar, Filter, RotateCcw, AlertTriangle, AlertCircle,
  CheckCircle2, Target, BarChart3, Clock, FileDown, ChevronDown, ChevronUp, Upload, X,
  Mail, Image, Send, Expand
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

// Helper to parse dates
const parseDate = (dateStr) => {
  if (!dateStr) return null;
  const str = String(dateStr).trim();
  
  const numVal = parseFloat(str);
  if (!isNaN(numVal) && numVal > 40000 && numVal < 60000) {
    const excelEpoch = new Date(1899, 11, 30);
    return new Date(excelEpoch.getTime() + numVal * 24 * 60 * 60 * 1000);
  }
  
  let parts;
  if (str.includes("-")) parts = str.split("-");
  else if (str.includes("/")) parts = str.split("/");
  else return null;
  
  if (parts.length !== 3) return null;
  const [m, d, y] = parts.map(p => parseInt(p, 10));
  return new Date(y, m - 1, d);
};

const formatDateStr = (date) => {
  if (!date) return "";
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const y = date.getFullYear();
  return `${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}/${y}`;
};

export default function WeeklyDDRReport({ ddrEntries = [], onClose, onUploadForReport }) {
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");
  const [stationFilter, setStationFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [shiftFilter, setShiftFilter] = useState("all");
  const [reportGenerated, setReportGenerated] = useState(false);
  const [copied, setCopied] = useState(false);
  const [expandedSections, setExpandedSections] = useState({
    executive: true,
    rca: true,
    deviation: true,
    corrective: true,
    openIssues: true,
    riskWatch: true,
    email: true,
  });
  const [expandedCorrectiveStation, setExpandedCorrectiveStation] = useState(null);
  const [generatedEmail, setGeneratedEmail] = useState("");
  const [emailCopied, setEmailCopied] = useState(false);
  const [showAllOpenItems, setShowAllOpenItems] = useState(false);
  
  // Upload state for this module
  const [uploadedFiles, setUploadedFiles] = useState({ SP: null, NP: null, BC: null });
  const [localEntries, setLocalEntries] = useState([]);
  const fileInputRef = useRef(null);
  const [uploadingRegion, setUploadingRegion] = useState(null);
  
  // Chart refs for export
  const rcaChartRef = useRef(null);

  // Combined entries from props and local uploads
  const allEntries = useMemo(() => {
    return [...ddrEntries, ...localEntries];
  }, [ddrEntries, localEntries]);

  // Parse entries with dates
  const entriesWithDates = useMemo(() => {
    return allEntries.map(entry => {
      const dateField = entry["Date (MM-DD-YYYY)"] || entry["Date"] || entry["date"];
      return {
        ...entry,
        _parsedDate: parseDate(dateField),
        _station: entry["Station"] || entry["station"] || "",
        _shift: entry["Shift"] || entry["shift"] || "",
        _category: entry["Issue Category"] || entry["issue_category"] || "",
        _description: entry["Issue Description"] || entry["issue_description"] || "",
        _kpi: entry["KPI Impacted"] || entry["KPI"] || entry["kpi_impacted"] || "",
        _impactUnits: parseFloat(entry["Impact Units"]) || 0,
        _impactValue: parseFloat(entry["Impact Value"]) || 0,
        _rootCause: entry["Root Cause"] || entry["root_cause"] || "",
        _owner: entry["Owner"] || entry["owner"] || "",
        _corrective: entry["Corrective Action"] || entry["corrective_action"] || "",
        _eta: entry["ETA"] || entry["eta"] || "",
        _status: entry["Status"] || entry["status"] || "",
        _notes: entry["Notes"] || entry["notes"] || "",
        _week: entry["Week"] || entry["week"] || "",
        _region: entry["_region"] || entry["region"] || "",
      };
    }).filter(e => e._parsedDate);
  }, [allEntries]);

  // Get unique values for filters
  const uniqueDates = useMemo(() => {
    const dates = [...new Set(entriesWithDates.map(e => formatDateStr(e._parsedDate)))].filter(Boolean);
    return dates.sort((a, b) => new Date(a) - new Date(b));
  }, [entriesWithDates]);

  const uniqueStations = useMemo(() => [...new Set(entriesWithDates.map(e => e._station))].filter(Boolean).sort(), [entriesWithDates]);
  const uniqueCategories = useMemo(() => [...new Set(entriesWithDates.map(e => e._category))].filter(Boolean).sort(), [entriesWithDates]);
  const uniqueStatuses = useMemo(() => [...new Set(entriesWithDates.map(e => e._status))].filter(Boolean).sort(), [entriesWithDates]);
  const uniqueShifts = useMemo(() => [...new Set(entriesWithDates.map(e => e._shift))].filter(Boolean).sort(), [entriesWithDates]);

  // Filter data
  const filteredEntries = useMemo(() => {
    return entriesWithDates.filter(entry => {
      const dateStr = formatDateStr(entry._parsedDate);
      if (dateStart && dateStr < dateStart) return false;
      if (dateEnd && dateStr > dateEnd) return false;
      if (stationFilter !== "all" && entry._station !== stationFilter) return false;
      if (categoryFilter !== "all" && entry._category !== categoryFilter) return false;
      if (statusFilter !== "all" && entry._status !== statusFilter) return false;
      if (shiftFilter !== "all" && entry._shift !== shiftFilter) return false;
      return true;
    });
  }, [entriesWithDates, dateStart, dateEnd, stationFilter, categoryFilter, statusFilter, shiftFilter]);

  // Calculate report metrics
  const reportData = useMemo(() => {
    if (filteredEntries.length === 0) return null;
    
    const entries = filteredEntries;
    const totalIssues = entries.length;
    const stations = [...new Set(entries.map(e => e._station))];
    const openIssues = entries.filter(e => e._status?.toLowerCase() !== "closed");
    const closedIssues = entries.filter(e => e._status?.toLowerCase() === "closed");
    const totalImpactUnits = entries.reduce((sum, e) => sum + e._impactUnits, 0);
    
    // Root cause analysis with percentages
    const rootCauses = {};
    entries.forEach(e => {
      const rc = e._rootCause || "Unspecified";
      if (!rootCauses[rc]) rootCauses[rc] = { cause: rc, count: 0, stations: new Set(), actions: new Set() };
      rootCauses[rc].count++;
      rootCauses[rc].stations.add(e._station);
      if (e._corrective) rootCauses[rc].actions.add(e._corrective);
    });
    const rcaSorted = Object.values(rootCauses).map(r => ({
      ...r,
      percentage: Math.round((r.count / totalIssues) * 100),
      stationCount: r.stations.size,
      stationList: [...r.stations].join(", "),
      actionsList: [...r.actions],
    })).sort((a, b) => b.count - a.count);
    
    // Corrective actions by station (with full list)
    const correctiveActions = {};
    entries.filter(e => e._corrective).forEach(e => {
      if (!correctiveActions[e._station]) correctiveActions[e._station] = [];
      correctiveActions[e._station].push({
        action: e._corrective,
        status: e._status,
        date: formatDateStr(e._parsedDate),
        rootCause: e._rootCause,
        category: e._category,
      });
    });
    
    // Risk watchlist
    const risks = [];
    const stationCounts = {};
    entries.forEach(e => {
      stationCounts[e._station] = (stationCounts[e._station] || 0) + 1;
    });
    Object.entries(stationCounts).filter(([_, c]) => c > 3).forEach(([station, count]) => {
      risks.push({
        category: "High Issue Frequency",
        observation: `${station} appeared ${count} times in DDR logs`,
        stations: station,
      });
    });
    rcaSorted.filter(r => r.count > 3).forEach(r => {
      risks.push({
        category: "Recurring Root Cause",
        observation: `"${r.cause}" appeared ${r.count} times (${r.percentage}%) across ${r.stationCount} station(s)`,
        stations: r.stationList,
      });
    });
    
    // Actions summary for executive - with station info
    const actionsWithStations = [];
    entries.filter(e => e._corrective).forEach(e => {
      const existing = actionsWithStations.find(a => a.action === e._corrective);
      if (existing) {
        existing.stations.add(e._station);
      } else {
        actionsWithStations.push({ action: e._corrective, stations: new Set([e._station]) });
      }
    });
    const uniqueActionsWithStations = actionsWithStations.map(a => ({
      action: a.action,
      stationList: [...a.stations].join(", ")
    }));
    
    // Stations with region info
    const stationsWithRegion = [...new Set(entries.map(e => e._station))].map(station => {
      const entry = entries.find(e => e._station === station);
      return { station, region: entry?._region || "Unknown" };
    });
    
    // All known stations (from all data including regions)
    const allKnownStations = [...new Set(entriesWithDates.map(e => e._station))];
    const stationsWithIssues = new Set(entries.map(e => e._station));
    const stationsWithoutIssues = allKnownStations.filter(s => !stationsWithIssues.has(s)).map(station => {
      const entry = entriesWithDates.find(e => e._station === station);
      return { station, region: entry?._region || "Unknown" };
    });
    
    return {
      totalIssues,
      stations,
      stationCount: stations.length,
      stationsWithRegion,
      stationsWithoutIssues,
      openIssues,
      closedIssues,
      totalImpactUnits: Math.round(totalImpactUnits),
      rcaSorted,
      correctiveActions,
      risks,
      topRootCauses: rcaSorted.slice(0, 3),
      uniqueActionsWithStations,
      closureRate: Math.round((closedIssues.length / totalIssues) * 100),
    };
  }, [filteredEntries, entriesWithDates]);

  // Handle file upload for a specific region
  const handleFileUpload = async (event, region) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet);
      
      // Add region tag
      const taggedData = jsonData.map(row => ({ ...row, _region: region }));
      
      setUploadedFiles(prev => ({ ...prev, [region]: file.name }));
      setLocalEntries(prev => {
        // Remove old entries for this region
        const filtered = prev.filter(e => e._region !== region);
        return [...filtered, ...taggedData];
      });
      
      toast.success(`Loaded ${jsonData.length} entries for ${region} region`);
    } catch (err) {
      toast.error(`Failed to parse ${file.name}`);
    }
    
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const triggerUpload = (region) => {
    setUploadingRegion(region);
    fileInputRef.current?.click();
  };

  const removeRegionFile = (region) => {
    setUploadedFiles(prev => ({ ...prev, [region]: null }));
    setLocalEntries(prev => prev.filter(e => e._region !== region));
    toast.info(`Removed ${region} region data`);
  };

  // Generate report
  const generateReport = () => {
    if (filteredEntries.length === 0) {
      toast.error("No data in selected date range");
      return;
    }
    setReportGenerated(true);
    generateEmailContent();
    toast.success(`Report generated with ${filteredEntries.length} entries`);
  };

  // Generate email content
  const generateEmailContent = () => {
    if (!reportData) return;
    
    const dateRange = dateStart && dateEnd ? `${dateStart} to ${dateEnd}` : "the selected period";
    
    let email = `Subject: Weekly DDR Summary Report - ${dateRange}\n\n`;
    email += `Hi Team,\n\n`;
    email += `Please find below the Weekly DDR Management Report summary.\n\n`;
    
    email += `**SUMMARY**\n`;
    email += `- Total Issues Logged: ${reportData.totalIssues}\n`;
    email += `- Resolved: ${reportData.closedIssues.length} (${reportData.closureRate}%)\n`;
    email += `- Open: ${reportData.openIssues.length}\n`;
    email += `- Stations Impacted: ${reportData.stationCount}\n`;
    // List stations with regions
    reportData.stationsWithRegion.forEach(s => {
      email += `  - ${s.station} (${s.region})\n`;
    });
    email += `\n`;
    
    // Stations that didn't appear
    if (reportData.stationsWithoutIssues.length > 0) {
      email += `**STATIONS WITH NO ISSUES LOGGED**\n`;
      reportData.stationsWithoutIssues.forEach(s => {
        email += `- ${s.station} (${s.region})\n`;
      });
      email += `\n`;
    }
    
    email += `**TOP ROOT CAUSES**\n`;
    reportData.topRootCauses.forEach((r, i) => {
      email += `${i + 1}. ${r.cause} - ${r.count} occurrences (${r.percentage}%)\n`;
    });
    email += `\n`;
    
    // List ALL corrective actions - no truncation
    email += `**KEY CORRECTIVE ACTIONS TAKEN**\n`;
    reportData.uniqueActionsWithStations.forEach((item) => {
      email += `- ${item.action} [${item.stationList}]\n`;
    });
    email += `\n`;
    
    // List ALL open items with FULL descriptions - no truncation
    if (reportData.openIssues.length > 0) {
      email += `**OPEN ITEMS REQUIRING FOLLOW-UP**\n`;
      reportData.openIssues.forEach(issue => {
        // Use full description without truncation
        const fullDescription = issue._description || "Issue details not provided";
        email += `- [${issue._station}] ${fullDescription} (Owner: ${issue._owner || "TBD"})\n`;
      });
      email += `\n`;
    }
    
    email += `**OPERATIONAL RISKS IDENTIFIED**\n`;
    if (reportData.risks.length > 0) {
      reportData.risks.forEach(risk => {
        email += `- ${risk.observation}\n`;
      });
    }
    // Always show stations that haven't appeared info
    if (reportData.stationsWithoutIssues.length > 0) {
      const noIssueStations = reportData.stationsWithoutIssues.map(s => `${s.station} (${s.region})`).join(", ");
      email += `- Stations with no DDR entries this period: ${noIssueStations}\n`;
    } else {
      // Show all stations that appeared
      const allStationsList = reportData.stationsWithRegion.map(s => `${s.station} (${s.region})`).join(", ");
      email += `- All loaded stations reported issues: ${allStationsList}\n`;
    }
    if (reportData.risks.length === 0 && reportData.stationsWithoutIssues.length === 0) {
      email += `- No other significant operational risks identified\n`;
    }
    email += `\n`;
    
    email += `Please review and let me know if you have any questions.\n\n`;
    email += `Best regards`;
    
    setGeneratedEmail(email);
  };

  // Reset filters
  const resetFilters = () => {
    setDateStart("");
    setDateEnd("");
    setStationFilter("all");
    setCategoryFilter("all");
    setStatusFilter("all");
    setShiftFilter("all");
    setReportGenerated(false);
    setGeneratedEmail("");
  };

  // Copy report as text
  const copyReport = () => {
    if (!reportData) return;
    
    const dateRange = dateStart && dateEnd ? `${dateStart} to ${dateEnd}` : "All Dates";
    
    let text = `WEEKLY DDR MANAGEMENT REPORT\n`;
    text += `Date Range: ${dateRange}\n`;
    text += `Generated: ${new Date().toLocaleDateString()}\n\n`;
    text += `${"=".repeat(60)}\n\n`;
    
    text += `EXECUTIVE SUMMARY\n${"-".repeat(40)}\n`;
    text += `Total Issues Logged: ${reportData.totalIssues}\n`;
    text += `Resolved: ${reportData.closedIssues.length} (${reportData.closureRate}%)\n`;
    text += `Open: ${reportData.openIssues.length}\n`;
    text += `Stations Impacted: ${reportData.stationCount}\n`;
    reportData.stationsWithRegion.forEach(s => {
      text += `  - ${s.station} (${s.region})\n`;
    });
    text += `\n`;
    
    text += `Major Root Causes:\n`;
    reportData.topRootCauses.forEach((r, i) => {
      text += `  ${i + 1}. ${r.cause} - ${r.percentage}% (${r.count} occurrences)\n`;
    });
    text += `\nKey Corrective Actions:\n`;
    reportData.uniqueActionsWithStations.slice(0, 5).forEach(item => {
      text += `  - ${item.action} [${item.stationList}]\n`;
    });
    if (reportData.openIssues.length > 0) {
      text += `\nOpen Items:\n`;
      reportData.openIssues.forEach(issue => {
        text += `  - [${issue._station}] ${issue._description} (Owner: ${issue._owner || "TBD"})\n`;
      });
    }
    
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success("Report copied to clipboard");
  };

  // Copy email
  const copyEmail = () => {
    navigator.clipboard.writeText(generatedEmail);
    setEmailCopied(true);
    setTimeout(() => setEmailCopied(false), 2000);
    toast.success("Email copied to clipboard");
  };

  // Export chart as image
  const exportChartAsImage = async (chartRef, filename) => {
    if (!chartRef?.current) return;
    
    try {
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(chartRef.current, { backgroundColor: '#ffffff' });
      const link = document.createElement('a');
      link.download = `${filename}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast.success(`Exported ${filename}.png`);
    } catch (err) {
      toast.error("Export failed - please try again");
    }
  };

  // Export to Excel
  const exportToExcel = () => {
    if (!reportData) return;
    
    const wb = XLSX.utils.book_new();
    
    const summaryData = [
      ["WEEKLY DDR MANAGEMENT REPORT"],
      ["Date Range", dateStart && dateEnd ? `${dateStart} to ${dateEnd}` : "All Dates"],
      ["Generated", new Date().toLocaleDateString()],
      [],
      ["EXECUTIVE SUMMARY"],
      ["Total Issues", reportData.totalIssues],
      ["Resolved Issues", reportData.closedIssues.length],
      ["Open Issues", reportData.openIssues.length],
      ["Closure Rate", `${reportData.closureRate}%`],
      ["Stations Impacted", reportData.stationCount],
    ];
    const summaryWs = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, summaryWs, "Summary");
    
    const rcaData = [
      ["Root Cause", "Count", "Percentage", "Stations Impacted"],
      ...reportData.rcaSorted.map(r => [r.cause, r.count, `${r.percentage}%`, r.stationList])
    ];
    const rcaWs = XLSX.utils.aoa_to_sheet(rcaData);
    XLSX.utils.book_append_sheet(wb, rcaWs, "Root Cause Analysis");
    
    if (reportData.openIssues.length > 0) {
      const openData = [
        ["Station", "Date", "Issue Description", "Root Cause", "Owner", "ETA"],
        ...reportData.openIssues.map(e => [e._station, formatDateStr(e._parsedDate), e._description, e._rootCause, e._owner, e._eta])
      ];
      const openWs = XLSX.utils.aoa_to_sheet(openData);
      XLSX.utils.book_append_sheet(wb, openWs, "Open Issues");
    }
    
    if (reportData.risks.length > 0) {
      const riskData = [
        ["Risk Category", "Observation", "Stations"],
        ...reportData.risks.map(r => [r.category, r.observation, r.stations])
      ];
      const riskWs = XLSX.utils.aoa_to_sheet(riskData);
      XLSX.utils.book_append_sheet(wb, riskWs, "Risk Watchlist");
    }
    
    const allData = filteredEntries.map(e => ({
      Date: formatDateStr(e._parsedDate),
      Station: e._station,
      Shift: e._shift,
      Category: e._category,
      Description: e._description,
      "KPI Impacted": e._kpi,
      "Impact Units": e._impactUnits,
      "Root Cause": e._rootCause,
      Owner: e._owner,
      "Corrective Action": e._corrective,
      ETA: e._eta,
      Status: e._status,
    }));
    const allWs = XLSX.utils.json_to_sheet(allData);
    XLSX.utils.book_append_sheet(wb, allWs, "All Data");
    
    const dateRange = dateStart && dateEnd ? `${dateStart.replace(/\//g, "-")}_to_${dateEnd.replace(/\//g, "-")}` : "all_dates";
    XLSX.writeFile(wb, `DDR_Weekly_Report_${dateRange}.xlsx`);
    toast.success("Report exported to Excel");
  };

  // Toggle section
  const toggleSection = (section) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  // Section header
  const SectionHeader = ({ title, section, icon: Icon }) => (
    <div 
      className="flex items-center justify-between cursor-pointer py-2 hover:bg-muted/50 px-2 rounded transition-colors"
      onClick={() => toggleSection(section)}
    >
      <div className="flex items-center gap-2">
        {Icon && <Icon className="w-5 h-5 text-primary" />}
        <h3 className="font-semibold text-lg">{title}</h3>
      </div>
      {expandedSections[section] ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
    </div>
  );

  // Bar chart with hover tooltips - with text wrapping for export
  const TooltipBarChart = ({ data, labelKey, valueKey, percentKey, maxValue }) => (
    <TooltipProvider>
      <div className="space-y-3 py-2" ref={rcaChartRef}>
        {data.map((item, idx) => {
          const val = item[valueKey] || 0;
          const pct = maxValue > 0 ? (val / maxValue) * 100 : 0;
          const fullLabel = item[labelKey] || "";
          
          return (
            <Tooltip key={idx}>
              <TooltipTrigger asChild>
                <div className="flex items-start gap-3 cursor-help">
                  <span className="text-sm w-48 leading-tight break-words min-h-[24px] flex items-center" style={{ wordBreak: 'break-word' }}>
                    {fullLabel}
                  </span>
                  <div className="flex-1 h-6 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden mt-0.5">
                    <div 
                      className={`h-full transition-all ${idx === 0 ? "bg-red-500" : idx === 1 ? "bg-orange-500" : idx === 2 ? "bg-amber-500" : "bg-blue-500"}`} 
                      style={{ width: `${Math.min(pct, 100)}%` }} 
                    />
                  </div>
                  <span className="text-sm font-mono w-20 text-right whitespace-nowrap">{val} ({item[percentKey]}%)</span>
                </div>
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-sm">
                <p className="font-medium">{fullLabel}</p>
                <p className="text-sm">{val} occurrences ({item[percentKey]}%)</p>
                <p className="text-xs text-muted-foreground">Stations: {item.stationList}</p>
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </TooltipProvider>
  );

  return (
    <div className="space-y-6" data-testid="weekly-ddr-report">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Weekly DDR Management Report</h2>
          <p className="text-muted-foreground">Generate leadership-ready operational reports from DDR data</p>
        </div>
        {reportGenerated && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={copyReport}>
              {copied ? <Check className="w-4 h-4 mr-2" /> : <Copy className="w-4 h-4 mr-2" />}
              {copied ? "Copied!" : "Copy Report"}
            </Button>
            <Button variant="outline" size="sm" onClick={exportToExcel}>
              <FileDown className="w-4 h-4 mr-2" />Export Excel
            </Button>
          </div>
        )}
      </div>

      {/* Upload Section for All Regions */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Upload className="w-4 h-4" />Upload DDR Files
          </CardTitle>
          <CardDescription>Upload DDR files for each region to generate a consolidated report</CardDescription>
        </CardHeader>
        <CardContent>
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => handleFileUpload(e, uploadingRegion)}
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {["SP", "NP", "BC"].map(region => (
              <div 
                key={region} 
                className={`border-2 border-dashed rounded-lg p-4 text-center transition-colors ${
                  uploadedFiles[region] ? "border-green-300 bg-green-50 dark:bg-green-950/30" : "border-slate-300 hover:border-slate-400"
                }`}
              >
                <p className="font-medium mb-2">{region} Region</p>
                {uploadedFiles[region] ? (
                  <div className="flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-green-600" />
                    <span className="text-sm text-green-700 truncate max-w-[120px]">{uploadedFiles[region]}</span>
                    <Button variant="ghost" size="sm" onClick={() => removeRegionFile(region)}>
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => triggerUpload(region)}>
                    <Upload className="w-4 h-4 mr-2" />Upload {region}
                  </Button>
                )}
              </div>
            ))}
          </div>
          {allEntries.length > 0 && (
            <p className="text-sm text-muted-foreground mt-3 text-center">
              Total: {entriesWithDates.length} valid entries loaded from {Object.values(uploadedFiles).filter(Boolean).length + (ddrEntries.length > 0 ? 1 : 0)} source(s)
            </p>
          )}
        </CardContent>
      </Card>

      {/* Report Filters */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Filter className="w-4 h-4" />Report Filters
          </CardTitle>
          <CardDescription>Select date range and filters before generating report</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Start Date</label>
              <Select value={dateStart || "all"} onValueChange={v => setDateStart(v === "all" ? "" : v)}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Start Date" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Dates</SelectItem>
                  {uniqueDates.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">End Date</label>
              <Select value={dateEnd || "all"} onValueChange={v => setDateEnd(v === "all" ? "" : v)}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="End Date" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Dates</SelectItem>
                  {uniqueDates.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Station</label>
              <Select value={stationFilter} onValueChange={setStationFilter}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Station" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Stations</SelectItem>
                  {uniqueStations.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Category</label>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {uniqueCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Status</label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  {uniqueStatuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Shift</label>
              <Select value={shiftFilter} onValueChange={setShiftFilter}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Shift" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Shifts</SelectItem>
                  {uniqueShifts.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end gap-2">
              <Button variant="outline" size="sm" onClick={resetFilters} className="h-9">
                <RotateCcw className="w-3 h-3 mr-1" />Reset
              </Button>
            </div>
          </div>
          
          <div className="mt-4 flex items-center justify-between">
            <div className="text-sm text-muted-foreground">
              {filteredEntries.length} entries selected from {entriesWithDates.length} total
            </div>
            <Button onClick={generateReport} disabled={filteredEntries.length === 0}>
              <FileText className="w-4 h-4 mr-2" />Generate Report
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Report Content */}
      {reportGenerated && reportData && (
        <div className="space-y-4">
          {/* Quick Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Card>
              <CardContent className="pt-4 pb-3">
                <p className="text-xs text-muted-foreground">Total Issues</p>
                <p className="text-2xl font-bold">{reportData.totalIssues}</p>
              </CardContent>
            </Card>
            <Card className="border-green-200 bg-green-50 dark:bg-green-950/30">
              <CardContent className="pt-4 pb-3">
                <p className="text-xs text-muted-foreground">Resolved</p>
                <p className="text-2xl font-bold text-green-600">{reportData.closedIssues.length} <span className="text-sm font-normal">({reportData.closureRate}%)</span></p>
              </CardContent>
            </Card>
            <Card className={reportData.openIssues.length > 0 ? "border-amber-200 bg-amber-50 dark:bg-amber-950/30" : ""}>
              <CardContent className="pt-4 pb-3">
                <p className="text-xs text-muted-foreground">Open</p>
                <p className={`text-2xl font-bold ${reportData.openIssues.length > 0 ? "text-amber-600" : ""}`}>{reportData.openIssues.length}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 pb-3">
                <p className="text-xs text-muted-foreground">Stations</p>
                <p className="text-2xl font-bold">{reportData.stationCount}</p>
              </CardContent>
            </Card>
          </div>

          {/* Executive Summary */}
          <Card>
            <SectionHeader title="Executive Summary" section="executive" icon={FileText} />
            {expandedSections.executive && (
              <CardContent className="pt-0">
                <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-lg space-y-3">
                  <p className="text-sm leading-relaxed">
                    <strong>{reportData.totalIssues} issues</strong> were logged across <strong>{reportData.stationCount} stations</strong> during the selected period.
                    {" "}<strong className="text-green-600">{reportData.closedIssues.length} ({reportData.closureRate}%)</strong> were resolved, 
                    with <strong className={reportData.openIssues.length > 0 ? "text-amber-600" : ""}>{reportData.openIssues.length} remaining open</strong>.
                  </p>
                  
                  <div>
                    <p className="font-medium text-sm mb-1">Major Root Causes:</p>
                    <ul className="text-sm space-y-1">
                      {reportData.topRootCauses.map((r, i) => (
                        <li key={i} className="flex items-center gap-2">
                          <Badge variant={i === 0 ? "destructive" : "secondary"} className="text-xs">
                            {r.percentage}%
                          </Badge>
                          <span>{r.cause} ({r.count} occurrences)</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  
                  <div>
                    <p className="font-medium text-sm mb-1">Key Corrective Actions Taken:</p>
                    <ul className="text-sm list-disc list-inside space-y-1">
                      {reportData.uniqueActionsWithStations.slice(0, 4).map((item, i) => (
                        <li key={i}>{item.action} <span className="text-muted-foreground">[{item.stationList}]</span></li>
                      ))}
                      {reportData.uniqueActionsWithStations.length > 4 && (
                        <li className="text-muted-foreground">...and {reportData.uniqueActionsWithStations.length - 4} more actions</li>
                      )}
                    </ul>
                  </div>
                  
                  {reportData.openIssues.length > 0 && (
                    <div>
                      <p className="font-medium text-sm mb-1 text-amber-700">Items Remaining Open:</p>
                      <ul className="text-sm space-y-1">
                        {(showAllOpenItems ? reportData.openIssues : reportData.openIssues.slice(0, 3)).map((issue, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
                            <span><strong>[{issue._station}]</strong> {issue._description}</span>
                          </li>
                        ))}
                      </ul>
                      {reportData.openIssues.length > 3 && (
                        <Button
                          variant="link"
                          size="sm"
                          className="text-amber-600 p-0 h-auto mt-1"
                          onClick={() => setShowAllOpenItems(!showAllOpenItems)}
                        >
                          {showAllOpenItems 
                            ? "Show less" 
                            : `...and ${reportData.openIssues.length - 3} more open items (click to expand)`}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            )}
          </Card>

          {/* Root Cause Analysis */}
          <Card>
            <SectionHeader title="Root Cause Analysis (RCA)" section="rca" icon={Target} />
            {expandedSections.rca && (
              <CardContent className="pt-0">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-medium">Root Cause Distribution</h4>
                  <Button variant="outline" size="sm" onClick={() => exportChartAsImage(rcaChartRef, "RCA_Distribution")}>
                    <Image className="w-3 h-3 mr-1" />Export as Image
                  </Button>
                </div>
                <TooltipBarChart 
                  data={reportData.rcaSorted.slice(0, 10)} 
                  labelKey="cause" 
                  valueKey="count"
                  percentKey="percentage"
                  maxValue={Math.max(...reportData.rcaSorted.map(r => r.count))}
                />
                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                  {reportData.topRootCauses.map((r, i) => (
                    <div key={i} className={`p-3 rounded-lg border ${i === 0 ? "bg-red-50 border-red-200 dark:bg-red-950/30" : "bg-slate-50 dark:bg-slate-900"}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-sm">#{i + 1}</span>
                        <Badge variant={i === 0 ? "destructive" : "secondary"}>{r.percentage}%</Badge>
                      </div>
                      <p className="text-sm mt-1 font-medium">{r.cause}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {r.count} occurrences • {r.stationCount} station(s)
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            )}
          </Card>

          {/* Deviation Analysis */}
          <Card>
            <SectionHeader title="Deviation Analysis" section="deviation" icon={AlertCircle} />
            {expandedSections.deviation && (
              <CardContent className="pt-0">
                <ScrollArea className="h-[300px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Station</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Issue Description</TableHead>
                        <TableHead>Root Cause</TableHead>
                        <TableHead className="text-right">Impact</TableHead>
                        <TableHead>Corrective Action</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredEntries.map((e, i) => (
                        <TableRow key={i}>
                          <TableCell className="font-medium">{e._station}</TableCell>
                          <TableCell className="font-mono text-xs">{formatDateStr(e._parsedDate)}</TableCell>
                          <TableCell className="max-w-[200px]">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="truncate block cursor-help">{e._description}</span>
                              </TooltipTrigger>
                              <TooltipContent side="top" className="max-w-md">
                                <p>{e._description}</p>
                              </TooltipContent>
                            </Tooltip>
                          </TableCell>
                          <TableCell className="max-w-[120px] truncate">{e._rootCause}</TableCell>
                          <TableCell className="text-right font-mono">{e._impactUnits}</TableCell>
                          <TableCell className="max-w-[150px] truncate">{e._corrective || "-"}</TableCell>
                          <TableCell>
                            <Badge variant={e._status?.toLowerCase() === "closed" ? "secondary" : "destructive"}>
                              {e._status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </CardContent>
            )}
          </Card>

          {/* Corrective Actions - with expandable station lists */}
          <Card>
            <SectionHeader title="Corrective Actions Implemented" section="corrective" icon={CheckCircle2} />
            {expandedSections.corrective && (
              <CardContent className="pt-0">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Object.entries(reportData.correctiveActions).slice(0, 9).map(([station, actions]) => (
                    <div key={station} className="border rounded-lg p-3">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-medium">{station}</h4>
                        <Badge variant="outline">{actions.length} actions</Badge>
                      </div>
                      <ul className="space-y-1">
                        {actions.slice(0, expandedCorrectiveStation === station ? actions.length : 2).map((a, i) => (
                          <li key={i} className="text-sm flex items-start gap-2">
                            {a.status?.toLowerCase() === "closed" ? 
                              <CheckCircle2 className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" /> : 
                              <Clock className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
                            }
                            <span className="truncate">{a.action}</span>
                          </li>
                        ))}
                      </ul>
                      {actions.length > 2 && (
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="w-full mt-2 text-xs"
                          onClick={() => setExpandedCorrectiveStation(expandedCorrectiveStation === station ? null : station)}
                        >
                          {expandedCorrectiveStation === station ? (
                            <>
                              <ChevronUp className="w-3 h-3 mr-1" />Show Less
                            </>
                          ) : (
                            <>
                              <Expand className="w-3 h-3 mr-1" />Show {actions.length - 2} More
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            )}
          </Card>

          {/* Open Issues Tracker */}
          <Card>
            <SectionHeader title="Open Issues Tracker" section="openIssues" icon={Clock} />
            {expandedSections.openIssues && (
              <CardContent className="pt-0">
                {reportData.openIssues.length === 0 ? (
                  <div className="text-center py-6 text-muted-foreground">
                    <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-green-500" />
                    <p>All issues resolved - no open items requiring follow-up.</p>
                  </div>
                ) : (
                  <ScrollArea className="h-[200px]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Station</TableHead>
                          <TableHead>Date</TableHead>
                          <TableHead>Issue Description</TableHead>
                          <TableHead>Owner</TableHead>
                          <TableHead>ETA</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {reportData.openIssues.map((e, i) => (
                          <TableRow key={i}>
                            <TableCell className="font-medium">{e._station}</TableCell>
                            <TableCell className="font-mono text-xs">{formatDateStr(e._parsedDate)}</TableCell>
                            <TableCell className="max-w-[250px] truncate">{e._description}</TableCell>
                            <TableCell>{e._owner || "-"}</TableCell>
                            <TableCell>{e._eta || "-"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                )}
              </CardContent>
            )}
          </Card>

          {/* Operational Risk Watchlist */}
          <Card>
            <SectionHeader title="Operational Risk Watchlist" section="riskWatch" icon={AlertTriangle} />
            {expandedSections.riskWatch && (
              <CardContent className="pt-0">
                {reportData.risks.length === 0 ? (
                  <div className="text-center py-6 text-muted-foreground">
                    <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-green-500" />
                    <p>No significant operational risks identified.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {reportData.risks.map((r, i) => (
                      <div key={i} className="flex items-start gap-3 p-3 border rounded-lg bg-amber-50 dark:bg-amber-950/30 border-amber-200">
                        <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="font-medium text-amber-800 dark:text-amber-200">{r.category}</p>
                          <p className="text-sm">{r.observation}</p>
                          <p className="text-xs text-muted-foreground mt-1">Stations: {r.stations}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            )}
          </Card>

          {/* Generated Email Section */}
          <Card>
            <SectionHeader title="Generated Email" section="email" icon={Mail} />
            {expandedSections.email && (
              <CardContent className="pt-0">
                <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-lg">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm text-muted-foreground">Email draft based on report data</p>
                    <Button variant="outline" size="sm" onClick={copyEmail}>
                      {emailCopied ? <Check className="w-4 h-4 mr-2" /> : <Copy className="w-4 h-4 mr-2" />}
                      {emailCopied ? "Copied!" : "Copy Email"}
                    </Button>
                  </div>
                  <Textarea 
                    value={generatedEmail} 
                    onChange={(e) => setGeneratedEmail(e.target.value)}
                    className="min-h-[350px] font-mono text-sm"
                    placeholder="Email content will be generated when report is created..."
                  />
                </div>
              </CardContent>
            )}
          </Card>
        </div>
      )}

      {/* Empty state */}
      {entriesWithDates.length === 0 && (
        <div className="flex flex-col items-center justify-center py-12">
          <FileText className="w-16 h-16 text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium mb-2">No DDR Data Available</h3>
          <p className="text-muted-foreground text-center max-w-md mb-4">
            Upload DDR files for each region above, or upload data in the "Review DDR" tab first.
          </p>
        </div>
      )}
    </div>
  );
}
