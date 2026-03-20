 "use client";
import { useState, useMemo } from "react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import {
  Upload, FileText, Settings, BarChart3, TrendingUp, TrendingDown,
  Building2, Target, Truck, Users, Calendar, AlertTriangle, AlertCircle,
  CheckCircle2, Filter, RotateCcw, Download, Clock, Package, ArrowUpRight,
  ArrowDownRight, Home, Activity, Shield, Zap, Search, FileDown
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { Checkbox } from "@/components/ui/checkbox";

// Default thresholds
const DEFAULT_THRESHOLDS = {
  forecastVariance: 10,
  eddPercent: 95,
  fdaPercent: 97,
  rdpPercent: 95,
  waveDelayMinutes: 30,
  returnRate: 3,
  volumePerSorterMin: 100,
  deliveriesPerRouteMin: 20,
};

// Schema fields matching BC Stations Daily Tracker
const SCHEMA_FIELDS = [
  { key: "date", label: "Date", required: true, type: "date", aliases: ["date"] },
  { key: "station", label: "Station", required: true, type: "string", aliases: ["station"] },
  { key: "totalVolume", label: "Total Volume", required: false, type: "number", aliases: ["total volume", "totalvolume", "volume"] },
  { key: "forecastVolume", label: "Forecast Volume", required: false, type: "number", aliases: ["forecast volume", "forecastvolume", "forecast", "expected volume"] },
  { key: "deliveriesCompleted", label: "Deliveries Completed", required: false, type: "number", aliases: ["deliveries completed", "deliveries", "completed"] },
  { key: "amazon", label: "Amazon", required: false, type: "number", aliases: ["amazon"] },
  { key: "mtc", label: "MTC", required: false, type: "string", aliases: ["mtc"] },
  { key: "pur", label: "PUR", required: false, type: "string", aliases: ["pur"] },
  { key: "fdaPercent", label: "FDA (Prev Day %)", required: false, type: "number", aliases: ["fda", "fda (prev day %)", "fda %"] },
  { key: "rdpPercent", label: "RDP (Prev Day %)", required: false, type: "number", aliases: ["rdp", "rdp (prev day %)", "rdp %"] },
  { key: "eddPercent", label: "EDD (Prev Day %)", required: false, type: "number", aliases: ["edd", "edd (prev day %)", "edd %"] },
  { key: "csat", label: "CSAT (Prev Day)", required: false, type: "number", aliases: ["csat", "csat (prev day)"] },
  { key: "totalRoutes", label: "Total Routes", required: false, type: "number", aliases: ["total routes", "totalroutes", "routes"] },
  { key: "sorters", label: "Sorters", required: false, type: "number", aliases: ["sorters"] },
  { key: "routeRisk", label: "Route Risk", required: false, type: "string", aliases: ["route risk", "routerisk"] },
  { key: "wave0", label: "Wave 0 (Actual)", required: false, type: "string", aliases: ["wave 0", "wave0", "actual wave 0"] },
  { key: "wave1", label: "Wave 1 (Actual)", required: false, type: "string", aliases: ["wave 1", "wave1", "actual wave 1"] },
  { key: "wave2", label: "Wave 2 (Actual)", required: false, type: "string", aliases: ["wave 2", "wave2", "actual wave 2"] },
  { key: "wave3", label: "Wave 3 (Actual)", required: false, type: "string", aliases: ["wave 3", "wave3", "actual wave 3"] },
  { key: "estWave0", label: "Est. Wave 0", required: false, type: "string", aliases: ["est wave 0", "estimated wave 0", "estwave0"] },
  { key: "estWave1", label: "Est. Wave 1", required: false, type: "string", aliases: ["est wave 1", "estimated wave 1", "estwave1"] },
  { key: "estWave2", label: "Est. Wave 2", required: false, type: "string", aliases: ["est wave 2", "estimated wave 2", "estwave2"] },
  { key: "estWave3", label: "Est. Wave 3", required: false, type: "string", aliases: ["est wave 3", "estimated wave 3", "estwave3"] },
  { key: "trailerStatus", label: "Trailer Status", required: false, type: "string", aliases: ["trailer status", "trailerstatus"] },
  { key: "mtcTruckStatus", label: "MTC Truck Status", required: false, type: "string", aliases: ["mtc truck status", "mtctruckstatus"] },
  { key: "ferryBoardedTime", label: "Ferry Boarded Time", required: false, type: "string", aliases: ["ferry boarded time", "ferry time", "ferryboardedtime"] },
  { key: "deliveryReturns", label: "Delivery Returns", required: false, type: "number", aliases: ["delivery returns", "returns", "deliveryreturns"] },
  { key: "failedPur", label: "Failed PUR", required: false, type: "number", aliases: ["failed pur", "failedpur", "pur failures"] },
  { key: "dna", label: "DNA (Did Not Attempt)", required: false, type: "number", aliases: ["dna", "did not attempt"] },
  { key: "comments", label: "Notes / Comments", required: false, type: "string", aliases: ["notes", "comments", "notes / comments"] },
];

// Demo data with forecast, service failures, and wave timing
const DEMO_DATA = [
  { date: "2026-02-24", region: "BC", station: "DELT", totalVolume: 4500, forecastVolume: 4300, deliveriesCompleted: 4350, totalRoutes: 45, sorters: 35, fdaPercent: 98.2, eddPercent: 96.5, rdpPercent: 97.1, deliveryReturns: 12, failedPur: 3, dna: 5, trailerStatus: "On Time", estWave0: "05:30", estWave1: "06:45", wave0: "05:32", wave1: "06:48", ferryBoardedTime: "", mtcTruckStatus: "On Time", comments: "" },
  { date: "2026-02-24", region: "BC", station: "SQUA", totalVolume: 2800, forecastVolume: 3100, deliveriesCompleted: 2650, totalRoutes: 28, sorters: 22, fdaPercent: 97.5, eddPercent: 94.2, rdpPercent: 96.8, deliveryReturns: 28, failedPur: 8, dna: 12, trailerStatus: "Delayed 15min", estWave0: "05:30", estWave1: "06:45", wave0: "05:45", wave1: "07:00", ferryBoardedTime: "04:30", mtcTruckStatus: "On Time", comments: "Ferry delay - late departure from Horseshoe Bay" },
  { date: "2026-02-24", region: "BC", station: "VICT", totalVolume: 3200, forecastVolume: 2900, deliveriesCompleted: 3050, totalRoutes: 32, sorters: 28, fdaPercent: 96.8, eddPercent: 93.1, rdpPercent: 95.2, deliveryReturns: 22, failedPur: 5, dna: 8, trailerStatus: "On Time", estWave0: "05:30", estWave1: "06:30", wave0: "05:28", wave1: "06:32", ferryBoardedTime: "", mtcTruckStatus: "On Time", comments: "" },
  { date: "2026-02-25", region: "BC", station: "DELT", totalVolume: 4800, forecastVolume: 4600, deliveriesCompleted: 4650, totalRoutes: 48, sorters: 38, fdaPercent: 98.5, eddPercent: 97.2, rdpPercent: 97.8, deliveryReturns: 8, failedPur: 2, dna: 4, trailerStatus: "On Time", estWave0: "05:30", estWave1: "06:45", wave0: "05:30", wave1: "06:44", ferryBoardedTime: "", mtcTruckStatus: "On Time", comments: "" },
  { date: "2026-02-25", region: "BC", station: "SQUA", totalVolume: 2950, forecastVolume: 2850, deliveriesCompleted: 2800, totalRoutes: 30, sorters: 24, fdaPercent: 97.8, eddPercent: 95.5, rdpPercent: 96.2, deliveryReturns: 18, failedPur: 4, dna: 6, trailerStatus: "On Time", estWave0: "05:30", estWave1: "06:45", wave0: "05:35", wave1: "06:50", ferryBoardedTime: "04:15", mtcTruckStatus: "On Time", comments: "" },
  { date: "2026-02-25", region: "BC", station: "VICT", totalVolume: 3400, forecastVolume: 3500, deliveriesCompleted: 3200, totalRoutes: 34, sorters: 30, fdaPercent: 97.2, eddPercent: 94.8, rdpPercent: 96.5, deliveryReturns: 35, failedPur: 12, dna: 15, trailerStatus: "Delayed 25min", estWave0: "05:30", estWave1: "06:45", wave0: "05:55", wave1: "07:10", ferryBoardedTime: "", mtcTruckStatus: "Delayed", comments: "Weather delay - heavy fog on highway" },
  { date: "2026-02-26", region: "BC", station: "DELT", totalVolume: 5100, forecastVolume: 4800, deliveriesCompleted: 4950, totalRoutes: 51, sorters: 40, fdaPercent: 98.8, eddPercent: 97.5, rdpPercent: 98.1, deliveryReturns: 10, failedPur: 2, dna: 3, trailerStatus: "On Time", estWave0: "05:30", estWave1: "06:45", wave0: "05:29", wave1: "06:43", ferryBoardedTime: "", mtcTruckStatus: "On Time", comments: "" },
  { date: "2026-02-26", region: "BC", station: "SQUA", totalVolume: 2700, forecastVolume: 2900, deliveriesCompleted: 2550, totalRoutes: 27, sorters: 21, fdaPercent: 96.5, eddPercent: 92.8, rdpPercent: 94.5, deliveryReturns: 42, failedPur: 15, dna: 18, trailerStatus: "Delayed 45min", estWave0: "05:30", estWave1: "06:45", wave0: "06:15", wave1: "07:30", ferryBoardedTime: "05:30", mtcTruckStatus: "On Time", comments: "Ferry cancelled - mechanical issue, rebooked next sailing" },
  { date: "2026-02-26", region: "BC", station: "VICT", totalVolume: 3100, forecastVolume: 3200, deliveriesCompleted: 2900, totalRoutes: 31, sorters: 26, fdaPercent: 95.8, eddPercent: 91.5, rdpPercent: 93.8, deliveryReturns: 38, failedPur: 10, dna: 14, trailerStatus: "Delayed 30min", estWave0: "05:30", estWave1: "06:45", wave0: "06:00", wave1: "07:15", ferryBoardedTime: "", mtcTruckStatus: "Delayed", comments: "Staff shortage - 2 drivers called in sick" },
];

export default function AMPMDashboard() {
  const [activeTab, setActiveTab] = useState("overview");
  const [rawData, setRawData] = useState([]);
  const [processedData, setProcessedData] = useState(DEMO_DATA);
  const [columnMapping, setColumnMapping] = useState({});
  const [uploadedFile, setUploadedFile] = useState(null);
  const [previewData, setPreviewData] = useState([]);
  const [showMappingDialog, setShowMappingDialog] = useState(false);
  const [thresholds, setThresholds] = useState(DEFAULT_THRESHOLDS);
  const [dataQualityWarnings, setDataQualityWarnings] = useState([]);
  const [tableSearch, setTableSearch] = useState("");
  const [tableSortKey, setTableSortKey] = useState(null);
  const [tableSortDir, setTableSortDir] = useState("desc");
  const [selectedNotesEntry, setSelectedNotesEntry] = useState(null); // For root-cause notes panel
  const [showTrendSelector, setShowTrendSelector] = useState({ edd: true, fda: true, rdp: true }); // For service trend chart
  
  // Filters - Multi-select
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");
  const [selectedRegions, setSelectedRegions] = useState([]);
  const [selectedStations, setSelectedStations] = useState([]);
  const [selectedWeekday, setSelectedWeekday] = useState("all");

  // Unique values for filters
  const uniqueRegions = useMemo(() => [...new Set(processedData.map(d => d.region).filter(Boolean))].sort(), [processedData]);
  const uniqueStations = useMemo(() => [...new Set(processedData.map(d => d.station).filter(Boolean))].sort(), [processedData]);
  const uniqueDates = useMemo(() => [...new Set(processedData.map(d => d.date).filter(Boolean))].sort(), [processedData]);

  // Filter data
  const filteredData = useMemo(() => {
    return processedData.filter(row => {
      if (dateStart && row.date < dateStart) return false;
      if (dateEnd && row.date > dateEnd) return false;
      if (selectedRegions.length > 0 && !selectedRegions.includes(row.region)) return false;
      if (selectedStations.length > 0 && !selectedStations.includes(row.station)) return false;
      if (selectedWeekday !== "all") {
        const d = new Date(row.date).getDay();
        const wkd = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 0 };
        if (wkd[selectedWeekday] !== d) return false;
      }
      return true;
    });
  }, [processedData, dateStart, dateEnd, selectedRegions, selectedStations, selectedWeekday]);

  // Calculate metrics for each row
  const dataWithMetrics = useMemo(() => {
    return filteredData.map(row => {
      const volumePerRoute = row.totalRoutes > 0 ? row.totalVolume / row.totalRoutes : null;
      const volumePerSorter = row.sorters > 0 ? row.totalVolume / row.sorters : null;
      const forecastAccuracy = row.forecastVolume > 0 
        ? ((row.totalVolume - row.forecastVolume) / row.forecastVolume * 100) 
        : null;
      const forecastRisk = forecastAccuracy !== null && Math.abs(forecastAccuracy) > thresholds.forecastVariance;
      
      const serviceRisk = (row.eddPercent && row.eddPercent < thresholds.eddPercent) ||
                         (row.fdaPercent && row.fdaPercent < thresholds.fdaPercent) ||
                         (row.rdpPercent && row.rdpPercent < thresholds.rdpPercent);
      const productivityRisk = (volumePerSorter !== null && volumePerSorter < thresholds.volumePerSorterMin) ||
                               (volumePerRoute !== null && volumePerRoute < thresholds.deliveriesPerRouteMin);
      const lateTrailer = row.trailerStatus && typeof row.trailerStatus === 'string' && 
                         row.trailerStatus.toLowerCase().includes("delay");
      const delayMinutes = lateTrailer ? parseDelayMinutes(row.trailerStatus) : 0;
      const reliabilityRisk = lateTrailer && delayMinutes > thresholds.waveDelayMinutes;
      
      return {
        ...row,
        volumePerRoute: volumePerRoute !== null ? Math.round(volumePerRoute * 10) / 10 : null,
        volumePerSorter: volumePerSorter !== null ? Math.round(volumePerSorter * 10) / 10 : null,
        forecastAccuracy: forecastAccuracy !== null ? Math.round(forecastAccuracy * 10) / 10 : null,
        forecastRisk,
        serviceRisk,
        productivityRisk,
        lateTrailer,
        delayMinutes,
        reliabilityRisk,
        hasRisk: serviceRisk || productivityRisk || reliabilityRisk || forecastRisk,
      };
    });
  }, [filteredData, thresholds]);

  // Parse delay minutes from status string
  function parseDelayMinutes(status) {
    if (!status || typeof status !== 'string') return 0;
    const match = status.match(/(\d+)\s*min/i);
    return match ? parseInt(match[1], 10) : 0;
  }

  // Aggregate metrics
  const metrics = useMemo(() => {
    if (dataWithMetrics.length === 0) return null;
    const m = dataWithMetrics;
    
    const totalVol = m.reduce((s, r) => s + (r.totalVolume || 0), 0);
    const totalForecast = m.reduce((s, r) => s + (r.forecastVolume || 0), 0);
    const totalDeliveries = m.reduce((s, r) => s + (r.deliveriesCompleted || 0), 0);
    const totalRoutes = m.reduce((s, r) => s + (r.totalRoutes || 0), 0);
    const totalSorters = m.reduce((s, r) => s + (r.sorters || 0), 0);
    
    const eddVals = m.filter(r => r.eddPercent != null).map(r => r.eddPercent);
    const fdaVals = m.filter(r => r.fdaPercent != null).map(r => r.fdaPercent);
    const rdpVals = m.filter(r => r.rdpPercent != null).map(r => r.rdpPercent);
    const vprVals = m.filter(r => r.volumePerRoute != null).map(r => r.volumePerRoute);
    const vpsVals = m.filter(r => r.volumePerSorter != null).map(r => r.volumePerSorter);
    const forecastAccVals = m.filter(r => r.forecastAccuracy != null).map(r => r.forecastAccuracy);
    
    const avg = arr => arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
    
    const forecastVariance = totalForecast > 0 ? ((totalVol - totalForecast) / totalForecast * 100) : null;
    const avgForecastAcc = avg(forecastAccVals);
    
    const stationsAtRisk = [...new Set(m.filter(r => r.hasRisk).map(r => r.station))].length;
    const stationsWithServiceRisk = [...new Set(m.filter(r => r.serviceRisk).map(r => r.station))].length;
    const stationsWithProdRisk = [...new Set(m.filter(r => r.productivityRisk).map(r => r.station))].length;
    const stationsOutsideForecast = [...new Set(m.filter(r => r.forecastRisk).map(r => r.station))].length;
    const lateTrailerCount = m.filter(r => r.lateTrailer).length;
    const reliabilityIssues = m.filter(r => r.reliabilityRisk).length;
    const avgDelay = m.filter(r => r.delayMinutes > 0).reduce((s, r) => s + r.delayMinutes, 0) / Math.max(lateTrailerCount, 1);
    const totalStations = [...new Set(m.map(r => r.station))].length;
    const riskPercent = totalStations > 0 ? Math.round(stationsAtRisk / totalStations * 100) : 0;
    
    return {
      totalVolume: totalVol,
      totalForecast,
      totalDeliveries,
      forecastVariance: forecastVariance !== null ? Math.round(forecastVariance * 10) / 10 : null,
      avgForecastAcc: avgForecastAcc !== null ? Math.round(avgForecastAcc * 10) / 10 : null,
      totalRoutes,
      totalSorters,
      avgEdd: avg(eddVals) ? Math.round(avg(eddVals) * 10) / 10 : null,
      avgFda: avg(fdaVals) ? Math.round(avg(fdaVals) * 10) / 10 : null,
      avgRdp: avg(rdpVals) ? Math.round(avg(rdpVals) * 10) / 10 : null,
      avgVolumePerRoute: avg(vprVals) ? Math.round(avg(vprVals) * 10) / 10 : null,
      avgVolumePerSorter: avg(vpsVals) ? Math.round(avg(vpsVals) * 10) / 10 : null,
      stationsAtRisk,
      stationsWithServiceRisk,
      stationsWithProdRisk,
      stationsOutsideForecast,
      totalStations,
      riskPercent,
      lateTrailerCount,
      onTimePercent: m.length > 0 ? Math.round((m.length - lateTrailerCount) / m.length * 100) : null,
      avgDelay: Math.round(avgDelay),
      reliabilityIssues,
      recordCount: m.length,
      // Service quality metrics
      totalDeliveryReturns: m.reduce((s, r) => s + (r.deliveryReturns || 0), 0),
      totalFailedPur: m.reduce((s, r) => s + (r.failedPur || 0), 0),
      totalDna: m.reduce((s, r) => s + (r.dna || 0), 0),
      avgReturnRate: totalDeliveries > 0 ? Math.round(m.reduce((s, r) => s + (r.deliveryReturns || 0), 0) / totalDeliveries * 1000) / 10 : null,
    };
  }, [dataWithMetrics]);

  // Station summary
  const stationSummary = useMemo(() => {
    const grouped = {};
    dataWithMetrics.forEach(row => {
      if (!row.station) return;
      if (!grouped[row.station]) grouped[row.station] = { station: row.station, region: row.region, rows: [] };
      grouped[row.station].rows.push(row);
    });
    
    return Object.values(grouped).map(g => {
      const rows = g.rows;
      const vol = rows.reduce((s, r) => s + (r.totalVolume || 0), 0);
      const forecast = rows.reduce((s, r) => s + (r.forecastVolume || 0), 0);
      const routes = rows.reduce((s, r) => s + (r.totalRoutes || 0), 0);
      const sorters = rows.reduce((s, r) => s + (r.sorters || 0), 0);
      const deliveries = rows.reduce((s, r) => s + (r.deliveriesCompleted || 0), 0);
      const edd = rows.filter(r => r.eddPercent != null).map(r => r.eddPercent);
      const fda = rows.filter(r => r.fdaPercent != null).map(r => r.fdaPercent);
      const rdp = rows.filter(r => r.rdpPercent != null).map(r => r.rdpPercent);
      const forecastAccVals = rows.filter(r => r.forecastAccuracy != null).map(r => r.forecastAccuracy);
      const avg = arr => arr.length > 0 ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length * 10) / 10 : null;
      const lateCount = rows.filter(r => r.lateTrailer).length;
      const totalDelay = rows.reduce((s, r) => s + (r.delayMinutes || 0), 0);
      
      // Service failure metrics
      const totalReturns = rows.reduce((s, r) => s + (r.deliveryReturns || 0), 0);
      const totalFailedPur = rows.reduce((s, r) => s + (r.failedPur || 0), 0);
      const totalDna = rows.reduce((s, r) => s + (r.dna || 0), 0);
      
      return {
        station: g.station, region: g.region,
        totalVolume: vol,
        totalForecast: forecast,
        totalDeliveries: deliveries,
        forecastAccuracy: avg(forecastAccVals),
        volumePerRoute: routes > 0 ? Math.round(vol / routes * 10) / 10 : null,
        volumePerSorter: sorters > 0 ? Math.round(vol / sorters * 10) / 10 : null,
        avgEdd: avg(edd), avgFda: avg(fda), avgRdp: avg(rdp),
        riskCount: rows.filter(r => r.hasRisk).length,
        serviceRiskCount: rows.filter(r => r.serviceRisk).length,
        prodRiskCount: rows.filter(r => r.productivityRisk).length,
        forecastRiskCount: rows.filter(r => r.forecastRisk).length,
        lateTrailerCount: lateCount,
        avgDelay: lateCount > 0 ? Math.round(totalDelay / lateCount) : 0,
        entryCount: rows.length,
        // Service failure metrics
        deliveryReturns: totalReturns,
        failedPur: totalFailedPur,
        dna: totalDna,
        returnRate: deliveries > 0 ? Math.round(totalReturns / deliveries * 1000) / 10 : null,
      };
    }).sort((a, b) => b.totalVolume - a.totalVolume);
  }, [dataWithMetrics]);

  // Daily trends
  const dailyTrends = useMemo(() => {
    const grouped = {};
    dataWithMetrics.forEach(row => {
      if (!row.date) return;
      if (!grouped[row.date]) grouped[row.date] = { date: row.date, rows: [] };
      grouped[row.date].rows.push(row);
    });
    
    return Object.values(grouped).map(g => {
      const rows = g.rows;
      const vol = rows.reduce((s, r) => s + (r.totalVolume || 0), 0);
      const forecast = rows.reduce((s, r) => s + (r.forecastVolume || 0), 0);
      const deliveries = rows.reduce((s, r) => s + (r.deliveriesCompleted || 0), 0);
      const edd = rows.filter(r => r.eddPercent != null).map(r => r.eddPercent);
      const fda = rows.filter(r => r.fdaPercent != null).map(r => r.fdaPercent);
      const rdp = rows.filter(r => r.rdpPercent != null).map(r => r.rdpPercent);
      const avg = arr => arr.length > 0 ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length * 10) / 10 : null;
      const lateCount = rows.filter(r => r.lateTrailer).length;
      const forecastVariance = forecast > 0 ? Math.round((vol - forecast) / forecast * 1000) / 10 : null;
      
      // Service failure metrics
      const returns = rows.reduce((s, r) => s + (r.deliveryReturns || 0), 0);
      const failedPur = rows.reduce((s, r) => s + (r.failedPur || 0), 0);
      const dna = rows.reduce((s, r) => s + (r.dna || 0), 0);
      
      return {
        date: g.date, 
        totalVolume: vol,
        forecastVolume: forecast,
        forecastVariance,
        avgEdd: avg(edd), avgFda: avg(fda), avgRdp: avg(rdp),
        stationCount: rows.length,
        lateTrailerCount: lateCount,
        onTimePercent: rows.length > 0 ? Math.round((rows.length - lateCount) / rows.length * 100) : null,
        deliveryReturns: returns,
        failedPur,
        dna,
        returnRate: deliveries > 0 ? Math.round(returns / deliveries * 1000) / 10 : null,
      };
    }).sort((a, b) => a.date.localeCompare(b.date));
  }, [dataWithMetrics]);

  // File upload
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data);
      const ws = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(ws, { defval: "" });
      if (json.length === 0) { toast.error("No data found"); return; }
      
      setRawData(json);
      setPreviewData(json.slice(0, 20));
      setUploadedFile(file.name);
      
      // Auto-map columns
      const cols = Object.keys(json[0]);
      const mapping = {};
      SCHEMA_FIELDS.forEach(field => {
        const match = cols.find(col => field.aliases?.some(a => col.toLowerCase().trim() === a.toLowerCase()));
        if (match) { mapping[field.key] = match; return; }
        const partial = cols.find(col => {
          const norm = col.toLowerCase().replace(/[^a-z0-9]/g, '');
          return field.aliases?.some(a => norm.includes(a.replace(/[^a-z0-9]/g, '')));
        });
        if (partial) mapping[field.key] = partial;
      });
      setColumnMapping(mapping);
      setShowMappingDialog(true);
      toast.success(`Loaded ${json.length} rows`);
    } catch (err) { toast.error(`Parse error: ${err.message}`); }
  };

  // Apply mapping
  const applyMapping = () => {
    const warnings = [];
    const mapped = rawData.map((row, idx) => {
      const newRow = { region: "BC" };
      SCHEMA_FIELDS.forEach(field => {
        const src = columnMapping[field.key];
        if (src && row[src] !== undefined && row[src] !== "") {
          let val = row[src];
          if (field.type === "number") {
            const num = String(val).replace(/[^0-9.-]/g, '');
            val = num ? parseFloat(num) : null;
          } else if (field.type === "date" && typeof val === "number") {
            const dt = new Date((val - 25569) * 86400 * 1000);
            val = dt.toISOString().split('T')[0];
          }
          newRow[field.key] = val;
        }
      });
      return newRow;
    }).filter(r => r.station && r.date);
    
    setDataQualityWarnings(warnings.slice(0, 10));
    setProcessedData(mapped.length > 0 ? mapped : DEMO_DATA);
    setShowMappingDialog(false);
    toast.success(`Processed ${mapped.length} records`);
  };

  // Reset filters
  const resetFilters = () => {
    setDateStart(""); setDateEnd("");
    setSelectedRegions([]); setSelectedStations([]);
    setSelectedWeekday("all"); setTableSearch("");
  };

  // Export data
  const exportData = (data, filename) => {
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Data");
    XLSX.writeFile(wb, `${filename}_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success("Exported");
  };

  // Format number
  const fmt = (v, d = 1) => v == null ? "-" : typeof v === "number" ? v.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }) : v;

  // Sort table
  const sortedData = (data, sortKey) => {
    if (!sortKey) return data;
    return [...data].sort((a, b) => {
      const av = a[sortKey], bv = b[sortKey];
      if (av == null) return 1; if (bv == null) return -1;
      const cmp = typeof av === "number" ? av - bv : String(av).localeCompare(String(bv));
      return tableSortDir === "asc" ? cmp : -cmp;
    });
  };

  // Toggle multi-select
  const toggleMultiSelect = (arr, setArr, val) => {
    if (arr.includes(val)) setArr(arr.filter(v => v !== val));
    else setArr([...arr, val]);
  };

  // Render navigation
  const renderNav = () => (
    <div className="flex items-center gap-1 p-2 bg-slate-100 dark:bg-slate-800 rounded-lg mb-4 overflow-x-auto">
      {[
        { id: "overview", label: "Overview", icon: Home },
        { id: "forecast", label: "Volume & Forecast", icon: TrendingUp },
        { id: "productivity", label: "Productivity", icon: Users },
        { id: "service", label: "Service Quality", icon: Shield },
        { id: "reliability", label: "Linehaul Reliability", icon: Truck },
        { id: "upload", label: "Upload Data", icon: Upload },
        { id: "settings", label: "Settings", icon: Settings },
      ].map(tab => (
        <button key={tab.id} onClick={() => setActiveTab(tab.id)}
          className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
            activeTab === tab.id ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm" 
            : "text-slate-600 dark:text-slate-400 hover:text-slate-900"}`}>
          <tab.icon className="w-4 h-4" />{tab.label}
        </button>
      ))}
    </div>
  );

  // Render filters
  const renderFilters = () => (
    <Card className="mb-4">
      <CardContent className="py-3">
        <div className="flex items-center gap-3 flex-wrap">
          <Filter className="w-4 h-4 text-muted-foreground" />
          <Select value={dateStart || "all"} onValueChange={v => setDateStart(v === "all" ? "" : v)}>
            <SelectTrigger className="w-32 h-8 text-xs"><SelectValue placeholder="Start Date" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Dates</SelectItem>
              {uniqueDates.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground">to</span>
          <Select value={dateEnd || "all"} onValueChange={v => setDateEnd(v === "all" ? "" : v)}>
            <SelectTrigger className="w-32 h-8 text-xs"><SelectValue placeholder="End Date" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Dates</SelectItem>
              {uniqueDates.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
            </SelectContent>
          </Select>
          
          <div className="flex items-center gap-1">
            {uniqueStations.map(s => (
              <Badge key={s} variant={selectedStations.includes(s) ? "default" : "outline"} 
                className="cursor-pointer text-xs" onClick={() => toggleMultiSelect(selectedStations, setSelectedStations, s)}>
                {s}
              </Badge>
            ))}
          </div>
          
          <Select value={selectedWeekday} onValueChange={setSelectedWeekday}>
            <SelectTrigger className="w-28 h-8 text-xs"><SelectValue placeholder="Weekday" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Days</SelectItem>
              {["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map(d => 
                <SelectItem key={d} value={d}>{d.charAt(0).toUpperCase() + d.slice(1)}</SelectItem>)}
            </SelectContent>
          </Select>
          
          <Button variant="ghost" size="sm" onClick={resetFilters} className="h-8">
            <RotateCcw className="w-3 h-3 mr-1" />Reset
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportData(dataWithMetrics, "operations_data")} className="h-8 ml-auto">
            <Download className="w-3 h-3 mr-1" />Export
          </Button>
        </div>
      </CardContent>
    </Card>
  );

  // KPI Card component
  const KPICard = ({ label, value, suffix = "", threshold, inverse = false, icon: Icon }) => {
    const isRisk = threshold != null && value != null && (inverse ? value > threshold : value < threshold);
    return (
      <Card className={isRisk ? "border-red-300 bg-red-50 dark:bg-red-950" : ""}>
        <CardContent className="pt-4 pb-3">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className={`text-xl font-bold ${isRisk ? "text-red-600" : ""}`}>
                {fmt(value)}{suffix}
              </p>
            </div>
            {Icon && <Icon className={`w-5 h-5 ${isRisk ? "text-red-500" : "text-muted-foreground"}`} />}
          </div>
        </CardContent>
      </Card>
    );
  };

  // Bar chart component
  const BarChart = ({ data, valueKey, labelKey, maxValue, showDelta = false }) => (
    <div className="space-y-2">
      {data.map((item, idx) => {
        const val = item[valueKey] || 0;
        const pct = maxValue > 0 ? (val / maxValue) * 100 : 0;
        return (
          <div key={idx} className="flex items-center gap-3">
            <span className="text-sm font-mono w-20 truncate">{item[labelKey]}</span>
            <div className="flex-1 h-6 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden">
              <div className="h-full bg-blue-500 transition-all" style={{ width: `${Math.min(pct, 100)}%` }} />
            </div>
            <span className="text-sm font-mono w-20 text-right">{typeof val === "number" ? val.toLocaleString() : val}</span>
          </div>
        );
      })}
    </div>
  );

  // OVERVIEW
  const renderOverview = () => (
    <div className="space-y-4">
      {renderFilters()}
      
      {/* KPI Cards - 7 key metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <KPICard label="Total Volume" value={metrics?.totalVolume} icon={Package} />
        <KPICard label="Deliveries" value={metrics?.totalDeliveries} icon={Truck} />
        <KPICard label="Avg Forecast Acc" value={metrics?.avgForecastAcc !== null ? `${metrics.avgForecastAcc > 0 ? "+" : ""}${metrics.avgForecastAcc}` : null} suffix="%" icon={TrendingUp} />
        <KPICard label="Avg EDD %" value={metrics?.avgEdd} suffix="%" threshold={thresholds.eddPercent} icon={Target} />
        <KPICard label="Avg FDA %" value={metrics?.avgFda} suffix="%" threshold={thresholds.fdaPercent} icon={Target} />
        <KPICard label="Avg RDP %" value={metrics?.avgRdp} suffix="%" threshold={thresholds.rdpPercent} icon={Target} />
        <Card className={metrics?.riskPercent > 30 ? "border-red-300 bg-red-50 dark:bg-red-950" : ""}>
          <CardContent className="pt-4 pb-3">
            <p className="text-xs text-muted-foreground">Stations at Risk</p>
            <p className="text-xl font-bold">{metrics?.riskPercent || 0}%</p>
            <p className="text-xs text-muted-foreground">{metrics?.stationsAtRisk}/{metrics?.totalStations} stations</p>
          </CardContent>
        </Card>
      </div>
      
      {/* Trend Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Daily Volume Trend */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2"><TrendingUp className="w-4 h-4" />Daily Total Volume</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {dailyTrends.map(day => (
                <div key={day.date} className="flex items-center gap-3">
                  <span className="text-sm font-mono w-24">{day.date}</span>
                  <div className="flex-1 h-6 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden relative">
                    <div className="h-full bg-blue-500 transition-all" style={{ width: `${(day.totalVolume / Math.max(...dailyTrends.map(d => d.totalVolume))) * 100}%` }} />
                    {day.forecastVolume > 0 && (
                      <div className="absolute top-0 h-full w-0.5 bg-amber-500" style={{ left: `${(day.forecastVolume / Math.max(...dailyTrends.map(d => d.totalVolume))) * 100}%` }} />
                    )}
                  </div>
                  <span className="text-sm font-mono w-16 text-right">{day.totalVolume.toLocaleString()}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><div className="w-3 h-3 bg-blue-500 rounded" /> Actual</span>
              <span className="flex items-center gap-1"><div className="w-3 h-0.5 bg-amber-500" /> Forecast</span>
            </div>
          </CardContent>
        </Card>
        
        {/* Service Level Trend */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><Shield className="w-4 h-4" />Daily Service Levels</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {dailyTrends.map(day => (
                <div key={day.date} className="flex items-center gap-3">
                  <span className="text-sm font-mono w-24">{day.date}</span>
                  <Badge variant={day.avgEdd < thresholds.eddPercent ? "destructive" : "secondary"} className="text-xs w-16">EDD {fmt(day.avgEdd)}%</Badge>
                  <Badge variant={day.avgFda < thresholds.fdaPercent ? "destructive" : "secondary"} className="text-xs w-16">FDA {fmt(day.avgFda)}%</Badge>
                  <Badge variant={day.avgRdp < thresholds.rdpPercent ? "destructive" : "secondary"} className="text-xs w-16">RDP {fmt(day.avgRdp)}%</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
      
      {/* Station Ranking Table */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2"><Building2 className="w-4 h-4" />Station Performance Ranking</CardTitle>
            <Button variant="outline" size="sm" onClick={() => exportData(stationSummary, "station_ranking")}>
              <FileDown className="w-3 h-3 mr-1" />Export
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[400px]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Station</TableHead>
                  <TableHead>Region</TableHead>
                  <TableHead className="text-right">Total Volume</TableHead>
                  <TableHead className="text-right">Forecast Acc</TableHead>
                  <TableHead className="text-right">Vol/Route</TableHead>
                  <TableHead className="text-right">Vol/Sorter</TableHead>
                  <TableHead className="text-right">EDD %</TableHead>
                  <TableHead className="text-right">FDA %</TableHead>
                  <TableHead className="text-right">RDP %</TableHead>
                  <TableHead className="text-center">Risk Flags</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stationSummary.map(s => (
                  <TableRow key={s.station}>
                    <TableCell className="font-medium">{s.station}</TableCell>
                    <TableCell><Badge variant="outline" className="text-xs">{s.region}</Badge></TableCell>
                    <TableCell className="text-right font-mono">{s.totalVolume.toLocaleString()}</TableCell>
                    <TableCell className={`text-right font-mono ${s.forecastAccuracy !== null && Math.abs(s.forecastAccuracy) > thresholds.forecastVariance ? "text-red-600" : ""}`}>
                      {s.forecastAccuracy !== null ? `${s.forecastAccuracy > 0 ? "+" : ""}${fmt(s.forecastAccuracy)}%` : "-"}
                    </TableCell>
                    <TableCell className="text-right font-mono">{fmt(s.volumePerRoute)}</TableCell>
                    <TableCell className={`text-right font-mono ${s.volumePerSorter < thresholds.volumePerSorterMin ? "text-amber-600" : ""}`}>{fmt(s.volumePerSorter)}</TableCell>
                    <TableCell className={`text-right font-mono ${s.avgEdd < thresholds.eddPercent ? "text-red-600" : "text-green-600"}`}>{fmt(s.avgEdd)}%</TableCell>
                    <TableCell className={`text-right font-mono ${s.avgFda < thresholds.fdaPercent ? "text-red-600" : "text-green-600"}`}>{fmt(s.avgFda)}%</TableCell>
                    <TableCell className={`text-right font-mono ${s.avgRdp < thresholds.rdpPercent ? "text-red-600" : "text-green-600"}`}>{fmt(s.avgRdp)}%</TableCell>
                    <TableCell className="text-center">
                      {s.riskCount > 0 ? <Badge variant="destructive" className="text-xs">{s.riskCount}</Badge> : <Badge variant="secondary" className="text-xs">0</Badge>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );

  // VOLUME & FORECAST
  const renderForecast = () => {
    // Generate insight based on data
    const underForecasters = stationSummary.filter(s => s.forecastAccuracy !== null && s.forecastAccuracy > thresholds.forecastVariance);
    const overForecasters = stationSummary.filter(s => s.forecastAccuracy !== null && s.forecastAccuracy < -thresholds.forecastVariance);
    
    let insight = "";
    if (underForecasters.length > 0) {
      insight = `${underForecasters.map(s => s.station).join(" and ")} ${underForecasters.length > 1 ? "have" : "has"} repeatedly under-forecasted volume over the selected period.`;
    }
    if (overForecasters.length > 0) {
      if (insight) insight += " ";
      insight += `${overForecasters.map(s => s.station).join(" and ")} ${overForecasters.length > 1 ? "have" : "has"} over-forecasted volume.`;
    }
    if (!insight && metrics?.stationsOutsideForecast === 0) {
      insight = "All stations are within forecast tolerance for the selected period.";
    }
    
    // Sort stations by forecast accuracy (worst first)
    const stationsByForecast = [...stationSummary].filter(s => s.forecastAccuracy !== null)
      .sort((a, b) => Math.abs(b.forecastAccuracy) - Math.abs(a.forecastAccuracy));
    
    // Forecast exceptions
    const forecastExceptions = dataWithMetrics.filter(r => r.forecastRisk);
    
    return (
      <div className="space-y-4">
        {renderFilters()}
        
        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <KPICard label="Actual Volume" value={metrics?.totalVolume} icon={Package} />
          <KPICard label="Forecast Volume" value={metrics?.totalForecast} icon={TrendingUp} />
          <Card className={metrics?.forecastVariance !== null && Math.abs(metrics.forecastVariance) > thresholds.forecastVariance ? "border-red-300 bg-red-50" : ""}>
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground">Forecast Variance</p>
              <p className={`text-xl font-bold ${metrics?.forecastVariance !== null && Math.abs(metrics.forecastVariance) > thresholds.forecastVariance ? "text-red-600" : ""}`}>
                {metrics?.forecastVariance !== null ? `${metrics.forecastVariance > 0 ? "+" : ""}${fmt(metrics.forecastVariance)}%` : "-"}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground">Forecast Accuracy</p>
              <p className="text-xl font-bold">{metrics?.forecastVariance !== null ? `${fmt(100 - Math.abs(metrics.forecastVariance))}%` : "-"}</p>
            </CardContent>
          </Card>
          <KPICard label="Outside Tolerance" value={metrics?.stationsOutsideForecast} suffix=" stations" icon={AlertTriangle} />
        </div>
        
        {/* Insight Callout */}
        {insight && (
          <Card className="border-blue-300 bg-blue-50 dark:bg-blue-950 dark:border-blue-800">
            <CardContent className="py-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                <p className="text-sm text-blue-800 dark:text-blue-200">{insight}</p>
              </div>
            </CardContent>
          </Card>
        )}
        
        {/* Actual vs Forecast Trend */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Actual vs Forecast Volume by Date</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {dailyTrends.map((day) => {
                const maxVol = Math.max(...dailyTrends.map(d => Math.max(d.totalVolume, d.forecastVolume || 0)));
                const isOverTolerance = day.forecastVariance !== null && Math.abs(day.forecastVariance) > thresholds.forecastVariance;
                return (
                  <div key={day.date} className="grid grid-cols-[100px_1fr_100px_80px] gap-3 items-center">
                    <span className="text-sm font-mono">{day.date}</span>
                    <div className="relative h-8">
                      <div className="absolute inset-y-0 left-0 bg-blue-500 rounded-r h-full transition-all" 
                           style={{ width: `${(day.totalVolume / maxVol) * 100}%` }} />
                      {day.forecastVolume > 0 && (
                        <div className="absolute inset-y-2 left-0 bg-amber-400/60 rounded-r h-4 transition-all" 
                             style={{ width: `${(day.forecastVolume / maxVol) * 100}%` }} />
                      )}
                    </div>
                    <span className="text-sm font-mono text-right">{day.totalVolume.toLocaleString()}</span>
                    <span className={`text-xs text-right px-2 py-0.5 rounded ${isOverTolerance ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>
                      {day.forecastVariance !== null ? `${day.forecastVariance > 0 ? "+" : ""}${day.forecastVariance}%` : "-"}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 mt-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><div className="w-3 h-3 bg-blue-500 rounded" /> Actual</span>
              <span className="flex items-center gap-1"><div className="w-3 h-3 bg-amber-400 rounded" /> Forecast</span>
            </div>
          </CardContent>
        </Card>
        
        {/* Station Forecast Accuracy Comparison */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Forecast Accuracy by Station</CardTitle>
            <CardDescription>Sorted by variance (worst first)</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {stationsByForecast.map((station) => {
                const isOver = Math.abs(station.forecastAccuracy) > thresholds.forecastVariance;
                return (
                  <div key={station.station} className="flex items-center gap-3">
                    <span className="text-sm font-medium w-16">{station.station}</span>
                    <div className="flex-1 h-6 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden relative">
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="w-px h-full bg-slate-300" />
                      </div>
                      <div 
                        className={`absolute top-0 h-full transition-all ${station.forecastAccuracy > 0 ? "bg-blue-500 left-1/2" : "bg-amber-500 right-1/2"}`}
                        style={{ width: `${Math.min(Math.abs(station.forecastAccuracy) * 2, 50)}%` }}
                      />
                    </div>
                    <span className={`text-sm font-mono w-20 text-right ${isOver ? "text-red-600 font-medium" : ""}`}>
                      {station.forecastAccuracy > 0 ? "+" : ""}{fmt(station.forecastAccuracy)}%
                    </span>
                    {isOver && <AlertTriangle className="w-4 h-4 text-red-500" />}
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground mt-3">Center line = 0% variance. Blue = under-forecast, Amber = over-forecast.</p>
          </CardContent>
        </Card>
        
        {/* Forecast Heatmap (Station x Date) */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Forecast Variance Heatmap</CardTitle>
            <CardDescription>Station vs Date with variance %</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    <th className="text-left p-2">Station</th>
                    {[...new Set(dataWithMetrics.map(d => d.date))].sort().map(date => (
                      <th key={date} className="p-2 font-mono">{date.split('-').slice(1).join('/')}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...new Set(dataWithMetrics.map(d => d.station))].sort().map(station => (
                    <tr key={station}>
                      <td className="p-2 font-medium">{station}</td>
                      {[...new Set(dataWithMetrics.map(d => d.date))].sort().map(date => {
                        const entry = dataWithMetrics.find(d => d.station === station && d.date === date);
                        const variance = entry?.forecastAccuracy;
                        const isOver = variance !== null && variance !== undefined && Math.abs(variance) > thresholds.forecastVariance;
                        const bgColor = variance === null || variance === undefined ? "bg-slate-50" 
                          : isOver ? (variance > 0 ? "bg-red-200" : "bg-amber-200")
                          : "bg-green-100";
                        return (
                          <td key={date} className={`p-2 text-center ${bgColor}`}>
                            {variance !== null && variance !== undefined ? `${variance > 0 ? "+" : ""}${fmt(variance)}%` : "-"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><div className="w-3 h-3 bg-green-100 rounded" /> Within tolerance</span>
              <span className="flex items-center gap-1"><div className="w-3 h-3 bg-red-200 rounded" /> Under-forecast</span>
              <span className="flex items-center gap-1"><div className="w-3 h-3 bg-amber-200 rounded" /> Over-forecast</span>
            </div>
          </CardContent>
        </Card>
        
        {/* Exception Table */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Forecast Exceptions</CardTitle>
              <Button variant="outline" size="sm" onClick={() => exportData(forecastExceptions.map(r => ({
                Station: r.station, Date: r.date, "Actual Volume": r.totalVolume, "Forecast Volume": r.forecastVolume,
                "Variance %": r.forecastAccuracy, Comments: r.comments, Risk: "Yes"
              })), "forecast_exceptions")}>
                <FileDown className="w-3 h-3 mr-1" />CSV
              </Button>
            </div>
            <CardDescription>Records with variance exceeding ±{thresholds.forecastVariance}% threshold</CardDescription>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[300px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Station</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Actual Vol</TableHead>
                    <TableHead className="text-right">Forecast Vol</TableHead>
                    <TableHead className="text-right">Variance</TableHead>
                    <TableHead>Comments</TableHead>
                    <TableHead className="text-center">Risk</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {forecastExceptions.map((r, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{r.station}</TableCell>
                      <TableCell className="font-mono text-sm">{r.date}</TableCell>
                      <TableCell className="text-right font-mono">{r.totalVolume?.toLocaleString()}</TableCell>
                      <TableCell className="text-right font-mono">{r.forecastVolume?.toLocaleString()}</TableCell>
                      <TableCell className="text-right font-mono text-red-600">
                        {r.forecastAccuracy > 0 ? "+" : ""}{fmt(r.forecastAccuracy)}%
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-sm">{r.comments || "-"}</TableCell>
                      <TableCell className="text-center"><AlertTriangle className="w-4 h-4 text-red-500 mx-auto" /></TableCell>
                    </TableRow>
                  ))}
                  {forecastExceptions.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                        No forecast exceptions found - all stations within tolerance
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    );
  };

  // PRODUCTIVITY
  const renderProductivity = () => {
    const belowProdThreshold = stationSummary.filter(s => 
      (s.volumePerSorter && s.volumePerSorter < thresholds.volumePerSorterMin) ||
      (s.volumePerRoute && s.volumePerRoute < thresholds.deliveriesPerRouteMin)
    );
    
    return (
      <div className="space-y-4">
        {renderFilters()}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <KPICard label="Avg Vol/Route" value={metrics?.avgVolumePerRoute} icon={Truck} />
          <KPICard label="Avg Vol/Sorter" value={metrics?.avgVolumePerSorter} threshold={thresholds.volumePerSorterMin} icon={Users} />
          <KPICard label="Total Routes" value={metrics?.totalRoutes} icon={BarChart3} />
          <KPICard label="Total Sorters" value={metrics?.totalSorters} icon={Users} />
          <KPICard label="Below Threshold" value={belowProdThreshold.length} icon={AlertTriangle} />
        </div>
        
        {belowProdThreshold.length > 0 && (
          <Card className="border-amber-300 bg-amber-50 dark:bg-amber-950">
            <CardContent className="py-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5" />
                <p className="text-sm text-amber-800 dark:text-amber-200">
                  {belowProdThreshold.map(s => s.station).join(", ")} {belowProdThreshold.length > 1 ? "are" : "is"} below productivity thresholds.
                </p>
              </div>
            </CardContent>
          </Card>
        )}
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Volume per Route by Station</CardTitle></CardHeader>
            <CardContent>
              {stationSummary.map(s => (
                <div key={s.station} className="flex items-center gap-3 mb-2">
                  <span className="text-sm w-16">{s.station}</span>
                  <div className="flex-1 h-5 bg-slate-100 rounded overflow-hidden relative">
                    <div className={`h-full transition-all ${s.volumePerRoute < thresholds.deliveriesPerRouteMin ? "bg-amber-500" : "bg-blue-500"}`} 
                      style={{ width: `${Math.min((s.volumePerRoute || 0) / 150 * 100, 100)}%` }} />
                  </div>
                  <span className="text-sm font-mono w-12 text-right">{fmt(s.volumePerRoute)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Volume per Sorter by Station</CardTitle></CardHeader>
            <CardContent>
              {stationSummary.map(s => (
                <div key={s.station} className="flex items-center gap-3 mb-2">
                  <span className="text-sm w-16">{s.station}</span>
                  <div className="flex-1 h-5 bg-slate-100 rounded overflow-hidden relative">
                    <div className={`h-full transition-all ${s.volumePerSorter < thresholds.volumePerSorterMin ? "bg-red-500" : "bg-green-500"}`} 
                      style={{ width: `${Math.min((s.volumePerSorter || 0) / 200 * 100, 100)}%` }} />
                    <div className="absolute top-0 h-full w-px bg-slate-400" style={{ left: `${thresholds.volumePerSorterMin / 200 * 100}%` }} />
                  </div>
                  <span className={`text-sm font-mono w-12 text-right ${s.volumePerSorter < thresholds.volumePerSorterMin ? "text-red-600" : ""}`}>{fmt(s.volumePerSorter)}</span>
                </div>
              ))}
              <p className="text-xs text-muted-foreground mt-2">Line indicates threshold ({thresholds.volumePerSorterMin})</p>
            </CardContent>
          </Card>
        </div>
        
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Productivity Details</CardTitle>
              <Button variant="outline" size="sm" onClick={() => exportData(dataWithMetrics.map(r => ({
                Date: r.date, Station: r.station, Volume: r.totalVolume, Routes: r.totalRoutes, Sorters: r.sorters,
                "Vol/Route": r.volumePerRoute, "Vol/Sorter": r.volumePerSorter, "Risk": r.productivityRisk ? "Yes" : "No"
              })), "productivity")}>
                <FileDown className="w-3 h-3 mr-1" />CSV
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[300px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Station</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Volume</TableHead>
                    <TableHead className="text-right">Routes</TableHead>
                    <TableHead className="text-right">Sorters</TableHead>
                    <TableHead className="text-right">Vol/Route</TableHead>
                    <TableHead className="text-right">Vol/Sorter</TableHead>
                    <TableHead className="text-center">Risk</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dataWithMetrics.filter(r => r.productivityRisk).map((r, i) => (
                    <TableRow key={i}>
                      <TableCell>{r.station}</TableCell>
                      <TableCell className="font-mono text-sm">{r.date}</TableCell>
                      <TableCell className="text-right font-mono">{r.totalVolume?.toLocaleString()}</TableCell>
                      <TableCell className="text-right">{r.totalRoutes}</TableCell>
                      <TableCell className="text-right">{r.sorters}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(r.volumePerRoute)}</TableCell>
                      <TableCell className={`text-right font-mono ${r.volumePerSorter < thresholds.volumePerSorterMin ? "text-red-600" : ""}`}>{fmt(r.volumePerSorter)}</TableCell>
                      <TableCell className="text-center"><AlertTriangle className="w-4 h-4 text-amber-500 mx-auto" /></TableCell>
                    </TableRow>
                  ))}
                  {dataWithMetrics.filter(r => r.productivityRisk).length === 0 && (
                    <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">No productivity issues found</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    );
  };

  // SERVICE QUALITY
  const renderServiceQuality = () => {
    const serviceIssues = dataWithMetrics.filter(r => r.serviceRisk);
    
    // Generate summary insight
    const generateServiceInsight = () => {
      const volumeCorrelation = dailyTrends.filter(d => d.totalVolume > (metrics?.totalVolume / dailyTrends.length * 1.1) && (d.avgEdd < thresholds.eddPercent || d.avgFda < thresholds.fdaPercent));
      if (volumeCorrelation.length > 0) {
        return "Service quality dropped after volume spikes. Consider reviewing capacity planning on high-volume days.";
      }
      const lowServiceStations = stationSummary.filter(s => s.serviceRiskCount > 0);
      if (lowServiceStations.length > 0) {
        const worst = lowServiceStations.sort((a, b) => b.serviceRiskCount - a.serviceRiskCount)[0];
        return `${worst.station} has the most service quality issues (${worst.serviceRiskCount} events). Focus root-cause analysis here.`;
      }
      if (metrics?.avgReturnRate && metrics.avgReturnRate > thresholds.returnRate) {
        return `Return rate (${metrics.avgReturnRate}%) exceeds threshold. Review delivery attempt patterns and customer access issues.`;
      }
      return "Service quality metrics are within acceptable thresholds across all stations.";
    };
    
    // Max values for charts
    const maxReturns = Math.max(...stationSummary.map(s => s.deliveryReturns || 0), 1);
    const maxFailures = Math.max(...stationSummary.map(s => (s.failedPur || 0) + (s.dna || 0)), 1);
    
    return (
      <div className="space-y-4">
        {renderFilters()}
        
        {/* KPI Cards - 5 cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <KPICard label="Avg EDD %" value={metrics?.avgEdd} suffix="%" threshold={thresholds.eddPercent} icon={Target} />
          <KPICard label="Avg FDA %" value={metrics?.avgFda} suffix="%" threshold={thresholds.fdaPercent} icon={Target} />
          <KPICard label="Avg RDP %" value={metrics?.avgRdp} suffix="%" threshold={thresholds.rdpPercent} icon={Target} />
          <KPICard label="Avg Return Rate" value={metrics?.avgReturnRate} suffix="%" threshold={thresholds.returnRate} inverse icon={Package} />
          <KPICard label="Stations Below" value={metrics?.stationsWithServiceRisk} icon={AlertTriangle} />
        </div>
        
        {/* Summary Callout */}
        <Card className="border-blue-300 bg-blue-50 dark:bg-blue-950 dark:border-blue-800">
          <CardContent className="py-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-blue-800 dark:text-blue-200">{generateServiceInsight()}</p>
            </div>
          </CardContent>
        </Card>
        
        {/* Trend Chart with selector */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Service Level Trends</CardTitle>
              <div className="flex items-center gap-2">
                {["EDD", "FDA", "RDP"].map(kpi => (
                  <label key={kpi} className="flex items-center gap-1 text-xs cursor-pointer">
                    <Checkbox 
                      checked={showTrendSelector[kpi.toLowerCase()]} 
                      onCheckedChange={(checked) => setShowTrendSelector(p => ({ ...p, [kpi.toLowerCase()]: !!checked }))}
                    />
                    {kpi}
                  </label>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {dailyTrends.map(day => {
                const eddLow = day.avgEdd < thresholds.eddPercent;
                const fdaLow = day.avgFda < thresholds.fdaPercent;
                const rdpLow = day.avgRdp < thresholds.rdpPercent;
                return (
                  <div key={day.date} className="flex items-center gap-3 p-2 rounded hover:bg-muted/50 cursor-pointer" 
                       onClick={() => setSelectedNotesEntry({ type: 'date', date: day.date, data: dataWithMetrics.filter(r => r.date === day.date) })}>
                    <span className="text-sm font-mono w-24">{day.date}</span>
                    {showTrendSelector.edd && <div className={`px-2 py-1 rounded text-xs font-mono ${eddLow ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>EDD {fmt(day.avgEdd)}%</div>}
                    {showTrendSelector.fda && <div className={`px-2 py-1 rounded text-xs font-mono ${fdaLow ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>FDA {fmt(day.avgFda)}%</div>}
                    {showTrendSelector.rdp && <div className={`px-2 py-1 rounded text-xs font-mono ${rdpLow ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>RDP {fmt(day.avgRdp)}%</div>}
                    <span className="text-xs text-muted-foreground ml-auto">Click for notes</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
        
        {/* Station Comparison Grouped Bar Chart */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Station Service Comparison (EDD, FDA, RDP)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stationSummary.map(s => (
                <div key={s.station} className="space-y-1" onClick={() => setSelectedNotesEntry({ type: 'station', station: s.station, data: dataWithMetrics.filter(r => r.station === s.station) })}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium w-16">{s.station}</span>
                    <div className="flex gap-2 text-xs">
                      <span className={s.avgEdd < thresholds.eddPercent ? "text-red-600" : "text-green-600"}>EDD: {fmt(s.avgEdd)}%</span>
                      <span className={s.avgFda < thresholds.fdaPercent ? "text-red-600" : "text-green-600"}>FDA: {fmt(s.avgFda)}%</span>
                      <span className={s.avgRdp < thresholds.rdpPercent ? "text-red-600" : "text-green-600"}>RDP: {fmt(s.avgRdp)}%</span>
                    </div>
                  </div>
                  <div className="flex gap-1 h-4">
                    <div className={`h-full rounded ${s.avgEdd < thresholds.eddPercent ? "bg-red-400" : "bg-blue-500"}`} style={{ width: `${(s.avgEdd || 0) / 3}%` }} title={`EDD: ${s.avgEdd}%`} />
                    <div className={`h-full rounded ${s.avgFda < thresholds.fdaPercent ? "bg-red-400" : "bg-green-500"}`} style={{ width: `${(s.avgFda || 0) / 3}%` }} title={`FDA: ${s.avgFda}%`} />
                    <div className={`h-full rounded ${s.avgRdp < thresholds.rdpPercent ? "bg-red-400" : "bg-amber-500"}`} style={{ width: `${(s.avgRdp || 0) / 3}%` }} title={`RDP: ${s.avgRdp}%`} />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><div className="w-3 h-3 bg-blue-500 rounded" /> EDD</span>
              <span className="flex items-center gap-1"><div className="w-3 h-3 bg-green-500 rounded" /> FDA</span>
              <span className="flex items-center gap-1"><div className="w-3 h-3 bg-amber-500 rounded" /> RDP</span>
            </div>
          </CardContent>
        </Card>
        
        {/* Returns and Failures Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Delivery Returns by Station</CardTitle>
            </CardHeader>
            <CardContent>
              {stationSummary.map(s => (
                <div key={s.station} className="flex items-center gap-3 mb-2 cursor-pointer hover:bg-muted/50 p-1 rounded"
                     onClick={() => setSelectedNotesEntry({ type: 'station', station: s.station, data: dataWithMetrics.filter(r => r.station === s.station) })}>
                  <span className="text-sm w-16">{s.station}</span>
                  <div className="flex-1 h-5 bg-slate-100 rounded overflow-hidden">
                    <div className="h-full bg-red-500 transition-all" style={{ width: `${((s.deliveryReturns || 0) / maxReturns) * 100}%` }} />
                  </div>
                  <span className="text-sm font-mono w-12 text-right">{s.deliveryReturns || 0}</span>
                </div>
              ))}
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Failed PUR & DNA by Station</CardTitle>
            </CardHeader>
            <CardContent>
              {stationSummary.map(s => {
                const failedTotal = (s.failedPur || 0) + (s.dna || 0);
                return (
                  <div key={s.station} className="flex items-center gap-3 mb-2 cursor-pointer hover:bg-muted/50 p-1 rounded"
                       onClick={() => setSelectedNotesEntry({ type: 'station', station: s.station, data: dataWithMetrics.filter(r => r.station === s.station) })}>
                    <span className="text-sm w-16">{s.station}</span>
                    <div className="flex-1 h-5 bg-slate-100 rounded overflow-hidden flex">
                      <div className="h-full bg-amber-500 transition-all" style={{ width: `${((s.failedPur || 0) / maxFailures) * 100}%` }} title={`Failed PUR: ${s.failedPur}`} />
                      <div className="h-full bg-purple-500 transition-all" style={{ width: `${((s.dna || 0) / maxFailures) * 100}%` }} title={`DNA: ${s.dna}`} />
                    </div>
                    <span className="text-sm font-mono w-16 text-right">{s.failedPur || 0}/{s.dna || 0}</span>
                  </div>
                );
              })}
              <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><div className="w-3 h-3 bg-amber-500 rounded" /> Failed PUR</span>
                <span className="flex items-center gap-1"><div className="w-3 h-3 bg-purple-500 rounded" /> DNA</span>
              </div>
            </CardContent>
          </Card>
        </div>
        
        {/* Returns/Failures by Date */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Returns & Failures Over Time</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {dailyTrends.map(day => {
                const maxDaily = Math.max(...dailyTrends.map(d => (d.deliveryReturns || 0) + (d.failedPur || 0) + (d.dna || 0)), 1);
                const totalFailures = (day.deliveryReturns || 0) + (day.failedPur || 0) + (day.dna || 0);
                return (
                  <div key={day.date} className="flex items-center gap-3 cursor-pointer hover:bg-muted/50 p-1 rounded"
                       onClick={() => setSelectedNotesEntry({ type: 'date', date: day.date, data: dataWithMetrics.filter(r => r.date === day.date) })}>
                    <span className="text-sm font-mono w-24">{day.date}</span>
                    <div className="flex-1 h-5 bg-slate-100 rounded overflow-hidden flex">
                      <div className="h-full bg-red-500" style={{ width: `${((day.deliveryReturns || 0) / maxDaily) * 100}%` }} />
                      <div className="h-full bg-amber-500" style={{ width: `${((day.failedPur || 0) / maxDaily) * 100}%` }} />
                      <div className="h-full bg-purple-500" style={{ width: `${((day.dna || 0) / maxDaily) * 100}%` }} />
                    </div>
                    <span className="text-xs font-mono w-24 text-right">{day.deliveryReturns}/{day.failedPur}/{day.dna}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><div className="w-3 h-3 bg-red-500 rounded" /> Returns</span>
              <span className="flex items-center gap-1"><div className="w-3 h-3 bg-amber-500 rounded" /> Failed PUR</span>
              <span className="flex items-center gap-1"><div className="w-3 h-3 bg-purple-500 rounded" /> DNA</span>
            </div>
          </CardContent>
        </Card>
        
        {/* Service Exception Table - Enhanced */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Service Exception Table</CardTitle>
              <Button variant="outline" size="sm" onClick={() => exportData(dataWithMetrics.map(r => ({
                Station: r.station, Date: r.date, "EDD %": r.eddPercent, "FDA %": r.fdaPercent, "RDP %": r.rdpPercent,
                "Delivery Returns": r.deliveryReturns, "Failed PUR": r.failedPur, DNA: r.dna, 
                Comments: r.comments, "Service Risk": r.serviceRisk ? "Yes" : "No"
              })), "service_exceptions")}>
                <FileDown className="w-3 h-3 mr-1" />CSV
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[350px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Station</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">EDD %</TableHead>
                    <TableHead className="text-right">FDA %</TableHead>
                    <TableHead className="text-right">RDP %</TableHead>
                    <TableHead className="text-right">Returns</TableHead>
                    <TableHead className="text-right">Failed PUR</TableHead>
                    <TableHead className="text-right">DNA</TableHead>
                    <TableHead>Comments</TableHead>
                    <TableHead className="text-center">Risk</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dataWithMetrics.map((r, i) => (
                    <TableRow key={i} className="cursor-pointer hover:bg-muted/50" 
                              onClick={() => setSelectedNotesEntry({ type: 'entry', station: r.station, date: r.date, data: [r] })}>
                      <TableCell className="font-medium">{r.station}</TableCell>
                      <TableCell className="font-mono text-sm">{r.date}</TableCell>
                      <TableCell className={`text-right font-mono ${r.eddPercent < thresholds.eddPercent ? "text-red-600 font-medium" : ""}`}>{fmt(r.eddPercent)}%</TableCell>
                      <TableCell className={`text-right font-mono ${r.fdaPercent < thresholds.fdaPercent ? "text-red-600 font-medium" : ""}`}>{fmt(r.fdaPercent)}%</TableCell>
                      <TableCell className={`text-right font-mono ${r.rdpPercent < thresholds.rdpPercent ? "text-red-600 font-medium" : ""}`}>{fmt(r.rdpPercent)}%</TableCell>
                      <TableCell className="text-right font-mono">{r.deliveryReturns || 0}</TableCell>
                      <TableCell className="text-right font-mono">{r.failedPur || 0}</TableCell>
                      <TableCell className="text-right font-mono">{r.dna || 0}</TableCell>
                      <TableCell className="max-w-[150px] truncate text-sm">{r.comments || "-"}</TableCell>
                      <TableCell className="text-center">
                        {r.serviceRisk ? <AlertTriangle className="w-4 h-4 text-red-500 mx-auto" /> : <CheckCircle2 className="w-4 h-4 text-green-500 mx-auto" />}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          </CardContent>
        </Card>
        
        {/* Root-Cause Notes Panel Dialog */}
        <Dialog open={!!selectedNotesEntry} onOpenChange={() => setSelectedNotesEntry(null)}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {selectedNotesEntry?.type === 'station' && `Notes for Station: ${selectedNotesEntry.station}`}
                {selectedNotesEntry?.type === 'date' && `Notes for Date: ${selectedNotesEntry.date}`}
                {selectedNotesEntry?.type === 'entry' && `Details: ${selectedNotesEntry.station} - ${selectedNotesEntry.date}`}
              </DialogTitle>
              <DialogDescription>Route risk, comments, and notes for the selected period</DialogDescription>
            </DialogHeader>
            <ScrollArea className="max-h-[400px]">
              <div className="space-y-3">
                {selectedNotesEntry?.data?.map((entry, i) => (
                  <div key={i} className="p-3 border rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium">{entry.station} - {entry.date}</span>
                      {entry.serviceRisk && <Badge variant="destructive">Service Risk</Badge>}
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-sm mb-2">
                      <div>EDD: <span className={entry.eddPercent < thresholds.eddPercent ? "text-red-600" : "text-green-600"}>{fmt(entry.eddPercent)}%</span></div>
                      <div>FDA: <span className={entry.fdaPercent < thresholds.fdaPercent ? "text-red-600" : "text-green-600"}>{fmt(entry.fdaPercent)}%</span></div>
                      <div>RDP: <span className={entry.rdpPercent < thresholds.rdpPercent ? "text-red-600" : "text-green-600"}>{fmt(entry.rdpPercent)}%</span></div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-sm mb-2">
                      <div>Returns: {entry.deliveryReturns || 0}</div>
                      <div>Failed PUR: {entry.failedPur || 0}</div>
                      <div>DNA: {entry.dna || 0}</div>
                    </div>
                    {entry.routeRisk && <p className="text-sm"><span className="font-medium">Route Risk:</span> {entry.routeRisk}</p>}
                    {entry.comments && <p className="text-sm"><span className="font-medium">Comments:</span> {entry.comments}</p>}
                    {!entry.routeRisk && !entry.comments && <p className="text-sm text-muted-foreground">No additional notes for this entry.</p>}
                  </div>
                ))}
                {(!selectedNotesEntry?.data || selectedNotesEntry.data.length === 0) && (
                  <p className="text-center text-muted-foreground py-4">No data available for this selection.</p>
                )}
              </div>
            </ScrollArea>
          </DialogContent>
        </Dialog>
      </div>
    );
  };

  // LINEHAUL RELIABILITY
  const renderReliability = () => {
    const reliabilityIssues = dataWithMetrics.filter(r => r.lateTrailer);
    const stationDelays = stationSummary.filter(s => s.lateTrailerCount > 0).sort((a, b) => b.avgDelay - a.avgDelay);
    const allStationsWithDelays = [...new Set(reliabilityIssues.map(r => r.station))];
    
    // Notes classifier - keyword-based tagging
    const classifyComment = (comment) => {
      if (!comment) return "Unknown";
      const c = comment.toLowerCase();
      if (c.includes("weather") || c.includes("fog") || c.includes("snow") || c.includes("rain") || c.includes("storm")) return "Weather";
      if (c.includes("ferry") || c.includes("sailing") || c.includes("boat")) return "Ferry Delay";
      if (c.includes("truck") || c.includes("vehicle") || c.includes("mechanical") || c.includes("breakdown")) return "Truck Delay";
      if (c.includes("staff") || c.includes("driver") || c.includes("sick") || c.includes("shortage") || c.includes("call")) return "Staffing";
      if (c.includes("traffic") || c.includes("accident") || c.includes("road")) return "Traffic";
      return "Unknown";
    };
    
    // Count delays by category
    const delaysByCategory = reliabilityIssues.reduce((acc, r) => {
      const cat = classifyComment(r.comments);
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    }, {});
    
    // Count late events per station (frequency chart)
    const lateEventsByStation = stationSummary.map(s => ({
      station: s.station,
      lateCount: s.lateTrailerCount,
    })).filter(s => s.lateCount > 0).sort((a, b) => b.lateCount - a.lateCount);
    
    // Parse time string to minutes for comparison
    const timeToMinutes = (timeStr) => {
      if (!timeStr) return null;
      const match = timeStr.match(/(\d{1,2}):(\d{2})/);
      if (!match) return null;
      return parseInt(match[1]) * 60 + parseInt(match[2]);
    };
    
    // Calculate wave delay for each entry
    const dataWithWaveDelays = dataWithMetrics.map(r => {
      const estWave0Min = timeToMinutes(r.estWave0);
      const actWave0Min = timeToMinutes(r.wave0);
      const estWave1Min = timeToMinutes(r.estWave1);
      const actWave1Min = timeToMinutes(r.wave1);
      
      const wave0Delay = estWave0Min !== null && actWave0Min !== null ? actWave0Min - estWave0Min : null;
      const wave1Delay = estWave1Min !== null && actWave1Min !== null ? actWave1Min - estWave1Min : null;
      
      return {
        ...r,
        wave0Delay,
        wave1Delay,
        maxWaveDelay: Math.max(wave0Delay || 0, wave1Delay || 0),
      };
    });
    
    // Generate reliability summary based on data patterns
    const generateReliabilitySummary = () => {
      const ferryStations = reliabilityIssues.filter(r => classifyComment(r.comments) === "Ferry Delay");
      const weatherIssues = reliabilityIssues.filter(r => classifyComment(r.comments) === "Weather");
      const staffingIssues = reliabilityIssues.filter(r => classifyComment(r.comments) === "Staffing");
      
      if (ferryStations.length > reliabilityIssues.length * 0.4) {
        const affectedStations = [...new Set(ferryStations.map(r => r.station))].join(", ");
        return `Most reliability issues are concentrated in ferry-dependent stations (${affectedStations}). Consider backup logistics plans for ferry disruptions.`;
      }
      if (weatherIssues.length > reliabilityIssues.length * 0.3) {
        return "Weather-related delays are a primary cause of reliability issues. Monitor weather forecasts and adjust schedules proactively.";
      }
      if (staffingIssues.length > 0) {
        return `Staffing shortages contributed to ${staffingIssues.length} delay event(s). Review driver scheduling and backup coverage.`;
      }
      if (stationDelays.length > 0) {
        const worstStation = stationDelays[0];
        return `${worstStation.station} has the highest average delay (${worstStation.avgDelay} min). Prioritize investigation of this station's linehaul operations.`;
      }
      return "Linehaul operations are running within acceptable reliability thresholds.";
    };
    
    const maxLateEvents = Math.max(...lateEventsByStation.map(s => s.lateCount), 1);
    
    return (
      <div className="space-y-4">
        {renderFilters()}
        
        {/* KPI Cards - 4 key metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KPICard label="On-Time Arrivals" value={metrics?.onTimePercent} suffix="%" threshold={80} icon={Clock} />
          <KPICard label="Avg Wave Delay" value={metrics?.avgDelay} suffix=" min" inverse threshold={thresholds.waveDelayMinutes} icon={Clock} />
          <KPICard label="Late Trailer Events" value={metrics?.lateTrailerCount} icon={Truck} />
          <KPICard label="Stations w/ Issues" value={allStationsWithDelays.length} icon={Building2} />
        </div>
        
        {/* Reliability Summary Box */}
        <Card className="border-amber-300 bg-amber-50 dark:bg-amber-950 dark:border-amber-800">
          <CardContent className="py-3">
            <div className="flex items-start gap-2">
              <Truck className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-amber-800 dark:text-amber-200">{generateReliabilitySummary()}</p>
            </div>
          </CardContent>
        </Card>
        
        {/* Timeline Chart - Estimated vs Actual Wave Times */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Wave Timing: Estimated vs Actual</CardTitle>
            <CardDescription>Shows Wave 0 and Wave 1 timing by date (click row for details)</CardDescription>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[250px]">
              <div className="space-y-2">
                {dataWithWaveDelays.map((r, i) => {
                  const hasDelay = (r.wave0Delay && r.wave0Delay > 5) || (r.wave1Delay && r.wave1Delay > 5);
                  return (
                    <div key={i} className={`flex items-center gap-3 p-2 rounded cursor-pointer hover:bg-muted/50 ${hasDelay ? "bg-red-50 dark:bg-red-950/30" : ""}`}
                         onClick={() => setSelectedNotesEntry({ type: 'entry', station: r.station, date: r.date, data: [r] })}>
                      <span className="text-xs font-mono w-20">{r.date}</span>
                      <span className="text-xs font-medium w-12">{r.station}</span>
                      <div className="flex-1 flex items-center gap-2">
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-muted-foreground">W0:</span>
                          <span className="text-xs font-mono bg-slate-100 dark:bg-slate-800 px-1 rounded">{r.estWave0 || "-"}</span>
                          <span className="text-xs">→</span>
                          <span className={`text-xs font-mono px-1 rounded ${r.wave0Delay && r.wave0Delay > 5 ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>{r.wave0 || "-"}</span>
                          {r.wave0Delay !== null && r.wave0Delay > 0 && <span className="text-xs text-red-600">+{r.wave0Delay}m</span>}
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-muted-foreground">W1:</span>
                          <span className="text-xs font-mono bg-slate-100 dark:bg-slate-800 px-1 rounded">{r.estWave1 || "-"}</span>
                          <span className="text-xs">→</span>
                          <span className={`text-xs font-mono px-1 rounded ${r.wave1Delay && r.wave1Delay > 5 ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>{r.wave1 || "-"}</span>
                          {r.wave1Delay !== null && r.wave1Delay > 0 && <span className="text-xs text-red-600">+{r.wave1Delay}m</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Average Delay by Station */}
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Average Wave Delay by Station</CardTitle></CardHeader>
            <CardContent>
              {stationDelays.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">No delays recorded</p>
              ) : (
                stationDelays.map(s => (
                  <div key={s.station} className="flex items-center gap-3 mb-2">
                    <span className="text-sm w-16">{s.station}</span>
                    <div className="flex-1 h-5 bg-slate-100 rounded overflow-hidden relative">
                      <div className={`h-full transition-all ${s.avgDelay > thresholds.waveDelayMinutes ? "bg-red-500" : "bg-amber-500"}`} 
                        style={{ width: `${Math.min(s.avgDelay / 60 * 100, 100)}%` }} />
                      <div className="absolute top-0 h-full w-px bg-slate-400" style={{ left: `${thresholds.waveDelayMinutes / 60 * 100}%` }} />
                    </div>
                    <span className={`text-sm font-mono w-16 text-right ${s.avgDelay > thresholds.waveDelayMinutes ? "text-red-600" : ""}`}>{s.avgDelay} min</span>
                  </div>
                ))
              )}
              <p className="text-xs text-muted-foreground mt-2">Threshold: {thresholds.waveDelayMinutes} min</p>
            </CardContent>
          </Card>
          
          {/* Frequency Chart - Late Events by Station */}
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Late Event Frequency by Station</CardTitle></CardHeader>
            <CardContent>
              {lateEventsByStation.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">No late events recorded</p>
              ) : (
                lateEventsByStation.map(s => (
                  <div key={s.station} className="flex items-center gap-3 mb-2">
                    <span className="text-sm w-16">{s.station}</span>
                    <div className="flex-1 h-5 bg-slate-100 rounded overflow-hidden">
                      <div className="h-full bg-blue-500 transition-all" style={{ width: `${(s.lateCount / maxLateEvents) * 100}%` }} />
                    </div>
                    <span className="text-sm font-mono w-12 text-right">{s.lateCount}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
        
        {/* Notes Classifier - Delay Categories */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Delay Root Causes (Auto-Classified)</CardTitle>
            <CardDescription>Based on keyword analysis of notes/comments</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {Object.entries(delaysByCategory).sort((a, b) => b[1] - a[1]).map(([cat, count]) => {
                const colors = {
                  "Weather": "bg-sky-100 text-sky-800 border-sky-300",
                  "Ferry Delay": "bg-blue-100 text-blue-800 border-blue-300",
                  "Truck Delay": "bg-orange-100 text-orange-800 border-orange-300",
                  "Staffing": "bg-purple-100 text-purple-800 border-purple-300",
                  "Traffic": "bg-red-100 text-red-800 border-red-300",
                  "Unknown": "bg-slate-100 text-slate-800 border-slate-300",
                };
                return (
                  <div key={cat} className={`p-3 rounded-lg border ${colors[cat] || colors.Unknown}`}>
                    <p className="text-2xl font-bold">{count}</p>
                    <p className="text-xs font-medium">{cat}</p>
                  </div>
                );
              })}
              {Object.keys(delaysByCategory).length === 0 && (
                <p className="col-span-full text-center text-muted-foreground py-4">No categorized delays found</p>
              )}
            </div>
          </CardContent>
        </Card>
        
        {/* Reliability Event Table - Enhanced */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Reliability Event Table</CardTitle>
              <Button variant="outline" size="sm" onClick={() => exportData(dataWithWaveDelays.filter(r => r.lateTrailer || r.maxWaveDelay > 5).map(r => ({
                Station: r.station, Date: r.date, "Trailer Status": r.trailerStatus, "MTC Truck Status": r.mtcTruckStatus,
                "Ferry Boarded": r.ferryBoardedTime || "-", "Est. Wave 0": r.estWave0, "Actual Wave 0": r.wave0, "Wave 0 Delay": r.wave0Delay,
                "Est. Wave 1": r.estWave1, "Actual Wave 1": r.wave1, "Wave 1 Delay": r.wave1Delay,
                "Total Delay (min)": r.delayMinutes, "Reliability Risk": r.reliabilityRisk ? "Yes" : "No",
                "Category": classifyComment(r.comments), Notes: r.comments
              })), "reliability_events")}>
                <FileDown className="w-3 h-3 mr-1" />CSV
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[350px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Station</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Trailer</TableHead>
                    <TableHead>MTC Truck</TableHead>
                    <TableHead>Ferry Time</TableHead>
                    <TableHead>Est. Waves</TableHead>
                    <TableHead>Actual Waves</TableHead>
                    <TableHead className="text-right">Delay</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-center">Risk</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dataWithWaveDelays.map((r, i) => {
                    const category = classifyComment(r.comments);
                    return (
                      <TableRow key={i} className="cursor-pointer hover:bg-muted/50"
                                onClick={() => setSelectedNotesEntry({ type: 'entry', station: r.station, date: r.date, data: [r] })}>
                        <TableCell className="font-medium">{r.station}</TableCell>
                        <TableCell className="font-mono text-xs">{r.date}</TableCell>
                        <TableCell>
                          <Badge variant={r.lateTrailer ? "destructive" : "secondary"} className="text-xs">
                            {r.trailerStatus || "N/A"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">{r.mtcTruckStatus || "-"}</TableCell>
                        <TableCell className="text-xs font-mono">{r.ferryBoardedTime || "-"}</TableCell>
                        <TableCell className="text-xs font-mono">{r.estWave0 || "-"}/{r.estWave1 || "-"}</TableCell>
                        <TableCell className="text-xs font-mono">{r.wave0 || "-"}/{r.wave1 || "-"}</TableCell>
                        <TableCell className={`text-right font-mono text-xs ${r.delayMinutes > thresholds.waveDelayMinutes ? "text-red-600 font-medium" : ""}`}>
                          {r.delayMinutes || 0}m
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">{category}</Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          {r.reliabilityRisk ? <AlertTriangle className="w-4 h-4 text-red-500 mx-auto" /> : <CheckCircle2 className="w-4 h-4 text-green-500 mx-auto" />}
                        </TableCell>
                        <TableCell className="max-w-[120px] truncate text-xs">{r.comments || "-"}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </ScrollArea>
          </CardContent>
        </Card>
        
        {/* Root-Cause Notes Panel Dialog (reused from Service Quality) */}
        <Dialog open={!!selectedNotesEntry} onOpenChange={() => setSelectedNotesEntry(null)}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {selectedNotesEntry?.type === 'station' && `Reliability Notes: ${selectedNotesEntry.station}`}
                {selectedNotesEntry?.type === 'date' && `Reliability Notes: ${selectedNotesEntry.date}`}
                {selectedNotesEntry?.type === 'entry' && `Details: ${selectedNotesEntry.station} - ${selectedNotesEntry.date}`}
              </DialogTitle>
              <DialogDescription>Wave timing, delay analysis, and notes</DialogDescription>
            </DialogHeader>
            <ScrollArea className="max-h-[400px]">
              <div className="space-y-3">
                {selectedNotesEntry?.data?.map((entry, i) => (
                  <div key={i} className="p-3 border rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium">{entry.station} - {entry.date}</span>
                      {entry.reliabilityRisk && <Badge variant="destructive">Reliability Risk</Badge>}
                      {entry.lateTrailer && <Badge variant="outline" className="ml-2">{entry.trailerStatus}</Badge>}
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-sm mb-2">
                      <div>
                        <p className="text-muted-foreground text-xs">Wave 0</p>
                        <p>Est: {entry.estWave0 || "-"} → Actual: {entry.wave0 || "-"}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Wave 1</p>
                        <p>Est: {entry.estWave1 || "-"} → Actual: {entry.wave1 || "-"}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-sm mb-2">
                      <div>MTC Truck: {entry.mtcTruckStatus || "-"}</div>
                      <div>Ferry: {entry.ferryBoardedTime || "-"}</div>
                      <div>Delay: {entry.delayMinutes || 0} min</div>
                    </div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-sm font-medium">Category:</span>
                      <Badge variant="outline">{classifyComment(entry.comments)}</Badge>
                    </div>
                    {entry.comments && <p className="text-sm"><span className="font-medium">Notes:</span> {entry.comments}</p>}
                    {!entry.comments && <p className="text-sm text-muted-foreground">No additional notes for this entry.</p>}
                  </div>
                ))}
                {(!selectedNotesEntry?.data || selectedNotesEntry.data.length === 0) && (
                  <p className="text-center text-muted-foreground py-4">No data available for this selection.</p>
                )}
              </div>
            </ScrollArea>
          </DialogContent>
        </Dialog>
      </div>
    );
  };

  // UPLOAD
  const renderUpload = () => (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Upload className="w-5 h-5" />Upload Station Data</CardTitle>
          <CardDescription>Upload AM/PM report data in Excel or CSV format</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer hover:border-primary/50 transition-colors">
            <Upload className="w-10 h-10 text-muted-foreground mb-2" />
            <p className="text-lg font-medium">{uploadedFile || "Drop file or click to browse"}</p>
            <p className="text-sm text-muted-foreground">Excel (.xlsx) or CSV</p>
            <input type="file" className="hidden" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} />
          </label>
          
          {uploadedFile && (
            <div className="flex items-center gap-2 text-sm">
              <CheckCircle2 className="w-4 h-4 text-green-500" />
              <span>{uploadedFile} ({rawData.length} rows)</span>
            </div>
          )}
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Current Data</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-4 gap-4">
            <div><p className="text-sm text-muted-foreground">Records</p><p className="text-2xl font-bold">{processedData.length}</p></div>
            <div><p className="text-sm text-muted-foreground">Stations</p><p className="text-2xl font-bold">{uniqueStations.length}</p></div>
            <div><p className="text-sm text-muted-foreground">Date Range</p><p className="text-sm font-medium">{uniqueDates[0]} to {uniqueDates[uniqueDates.length - 1]}</p></div>
          </div>
          {processedData === DEMO_DATA && (
            <div className="mt-4 p-3 bg-blue-50 rounded-lg">
              <p className="text-sm text-blue-700"><AlertCircle className="w-4 h-4 inline mr-1" />Showing demo data. Upload your file for real insights.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );

  // SETTINGS - Admin Panel
  const renderSettings = () => (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Settings className="w-5 h-5" />Admin Settings</CardTitle>
          <CardDescription>Configure operational thresholds for risk flagging and conditional formatting across all dashboards</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            
            {/* Service Quality Thresholds */}
            <div className="space-y-5">
              <div className="flex items-center gap-2 pb-2 border-b">
                <Shield className="w-5 h-5 text-blue-500" />
                <h4 className="font-semibold text-lg">Service Quality</h4>
              </div>
              
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label className="text-sm">EDD % Threshold</Label>
                  <Badge variant="outline" className="font-mono">{thresholds.eddPercent}%</Badge>
                </div>
                <Slider 
                  value={[thresholds.eddPercent]} 
                  onValueChange={([v]) => setThresholds(p => ({ ...p, eddPercent: v }))} 
                  max={100} min={80} step={1} 
                  className="w-full" 
                />
                <p className="text-xs text-muted-foreground">Flag stations below this EDD percentage (default: 95%)</p>
              </div>
              
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label className="text-sm">FDA % Threshold</Label>
                  <Badge variant="outline" className="font-mono">{thresholds.fdaPercent}%</Badge>
                </div>
                <Slider 
                  value={[thresholds.fdaPercent]} 
                  onValueChange={([v]) => setThresholds(p => ({ ...p, fdaPercent: v }))} 
                  max={100} min={80} step={1} 
                  className="w-full" 
                />
                <p className="text-xs text-muted-foreground">Flag stations below this FDA percentage (default: 97%)</p>
              </div>
              
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label className="text-sm">RDP % Threshold</Label>
                  <Badge variant="outline" className="font-mono">{thresholds.rdpPercent}%</Badge>
                </div>
                <Slider 
                  value={[thresholds.rdpPercent]} 
                  onValueChange={([v]) => setThresholds(p => ({ ...p, rdpPercent: v }))} 
                  max={100} min={80} step={1} 
                  className="w-full" 
                />
                <p className="text-xs text-muted-foreground">Flag stations below this RDP percentage (default: 95%)</p>
              </div>
              
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label className="text-sm">Return Rate Maximum</Label>
                  <Badge variant="outline" className="font-mono">{thresholds.returnRate}%</Badge>
                </div>
                <Slider 
                  value={[thresholds.returnRate]} 
                  onValueChange={([v]) => setThresholds(p => ({ ...p, returnRate: v }))} 
                  max={10} min={1} step={0.5} 
                  className="w-full" 
                />
                <p className="text-xs text-muted-foreground">Flag if return rate exceeds this percentage (default: 3%)</p>
              </div>
            </div>
            
            {/* Productivity Thresholds */}
            <div className="space-y-5">
              <div className="flex items-center gap-2 pb-2 border-b">
                <Users className="w-5 h-5 text-green-500" />
                <h4 className="font-semibold text-lg">Productivity</h4>
              </div>
              
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label className="text-sm">Volume per Sorter Min</Label>
                  <Badge variant="outline" className="font-mono">{thresholds.volumePerSorterMin}</Badge>
                </div>
                <Slider 
                  value={[thresholds.volumePerSorterMin]} 
                  onValueChange={([v]) => setThresholds(p => ({ ...p, volumePerSorterMin: v }))} 
                  max={200} min={50} step={5} 
                  className="w-full" 
                />
                <p className="text-xs text-muted-foreground">Minimum packages per sorter before flagging (default: 100)</p>
              </div>
              
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label className="text-sm">Deliveries per Route Min</Label>
                  <Badge variant="outline" className="font-mono">{thresholds.deliveriesPerRouteMin}</Badge>
                </div>
                <Slider 
                  value={[thresholds.deliveriesPerRouteMin]} 
                  onValueChange={([v]) => setThresholds(p => ({ ...p, deliveriesPerRouteMin: v }))} 
                  max={150} min={10} step={5} 
                  className="w-full" 
                />
                <p className="text-xs text-muted-foreground">Minimum deliveries per route before flagging (default: 20)</p>
              </div>
              
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label className="text-sm">Forecast Variance Tolerance</Label>
                  <Badge variant="outline" className="font-mono">±{thresholds.forecastVariance}%</Badge>
                </div>
                <Slider 
                  value={[thresholds.forecastVariance]} 
                  onValueChange={([v]) => setThresholds(p => ({ ...p, forecastVariance: v }))} 
                  max={30} min={5} step={1} 
                  className="w-full" 
                />
                <p className="text-xs text-muted-foreground">Flag stations outside this forecast variance (default: 10%)</p>
              </div>
            </div>
            
            {/* Reliability Thresholds */}
            <div className="space-y-5">
              <div className="flex items-center gap-2 pb-2 border-b">
                <Truck className="w-5 h-5 text-amber-500" />
                <h4 className="font-semibold text-lg">Linehaul Reliability</h4>
              </div>
              
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label className="text-sm">Wave Delay Threshold</Label>
                  <Badge variant="outline" className="font-mono">{thresholds.waveDelayMinutes} min</Badge>
                </div>
                <Slider 
                  value={[thresholds.waveDelayMinutes]} 
                  onValueChange={([v]) => setThresholds(p => ({ ...p, waveDelayMinutes: v }))} 
                  max={60} min={10} step={5} 
                  className="w-full" 
                />
                <p className="text-xs text-muted-foreground">Flag delays exceeding this many minutes (default: 30 min)</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
      
      {/* Current Thresholds Summary */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Current Threshold Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4">
            <div className="text-center p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
              <p className="text-2xl font-bold text-blue-600">{thresholds.eddPercent}%</p>
              <p className="text-xs text-muted-foreground">EDD Min</p>
            </div>
            <div className="text-center p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
              <p className="text-2xl font-bold text-blue-600">{thresholds.fdaPercent}%</p>
              <p className="text-xs text-muted-foreground">FDA Min</p>
            </div>
            <div className="text-center p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
              <p className="text-2xl font-bold text-blue-600">{thresholds.rdpPercent}%</p>
              <p className="text-xs text-muted-foreground">RDP Min</p>
            </div>
            <div className="text-center p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
              <p className="text-2xl font-bold text-red-600">{thresholds.returnRate}%</p>
              <p className="text-xs text-muted-foreground">Return Max</p>
            </div>
            <div className="text-center p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
              <p className="text-2xl font-bold text-green-600">{thresholds.volumePerSorterMin}</p>
              <p className="text-xs text-muted-foreground">Vol/Sorter</p>
            </div>
            <div className="text-center p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
              <p className="text-2xl font-bold text-green-600">{thresholds.deliveriesPerRouteMin}</p>
              <p className="text-xs text-muted-foreground">Del/Route</p>
            </div>
            <div className="text-center p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
              <p className="text-2xl font-bold text-amber-600">±{thresholds.forecastVariance}%</p>
              <p className="text-xs text-muted-foreground">Forecast Var</p>
            </div>
            <div className="text-center p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
              <p className="text-2xl font-bold text-amber-600">{thresholds.waveDelayMinutes}m</p>
              <p className="text-xs text-muted-foreground">Wave Delay</p>
            </div>
          </div>
        </CardContent>
      </Card>
      
      {/* Actions */}
      <Card>
        <CardContent className="py-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Reset All Thresholds</p>
              <p className="text-sm text-muted-foreground">Restore all settings to their default values</p>
            </div>
            <Button variant="outline" onClick={() => {
              setThresholds(DEFAULT_THRESHOLDS);
              toast.success("Thresholds reset to defaults");
            }}>
              <RotateCcw className="w-4 h-4 mr-2" />Reset to Defaults
            </Button>
          </div>
        </CardContent>
      </Card>
      
      {/* Threshold Guide */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2"><AlertCircle className="w-4 h-4" />Threshold Guide</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-3 h-3 rounded-full bg-green-500" />
                <span className="font-medium text-green-800 dark:text-green-200">Green (Good)</span>
              </div>
              <p className="text-green-700 dark:text-green-300">Metrics meeting or exceeding thresholds</p>
            </div>
            <div className="p-3 bg-amber-50 dark:bg-amber-950 rounded-lg border border-amber-200 dark:border-amber-800">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-3 h-3 rounded-full bg-amber-500" />
                <span className="font-medium text-amber-800 dark:text-amber-200">Amber (Warning)</span>
              </div>
              <p className="text-amber-700 dark:text-amber-300">Metrics within 2% of threshold</p>
            </div>
            <div className="p-3 bg-red-50 dark:bg-red-950 rounded-lg border border-red-200 dark:border-red-800">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-3 h-3 rounded-full bg-red-500" />
                <span className="font-medium text-red-800 dark:text-red-200">Red (Critical)</span>
              </div>
              <p className="text-red-700 dark:text-red-300">Metrics below threshold - needs attention</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  // Mapping Dialog
  const renderMappingDialog = () => (
    <Dialog open={showMappingDialog} onOpenChange={setShowMappingDialog}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Map Columns</DialogTitle>
          <DialogDescription>Match your file columns to required fields</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-4 my-4">
          {SCHEMA_FIELDS.map(field => (
            <div key={field.key} className="flex items-center gap-2">
              <Label className="w-36 text-sm">{field.label}{field.required && <span className="text-red-500">*</span>}</Label>
              <Select value={columnMapping[field.key] || "_none_"} onValueChange={(v) => setColumnMapping(p => ({ ...p, [field.key]: v === "_none_" ? "" : v }))}>
                <SelectTrigger className="flex-1"><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none_">-- None --</SelectItem>
                  {Object.keys(rawData[0] || {}).map(col => <SelectItem key={col} value={col}>{col}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setShowMappingDialog(false)}>Cancel</Button>
          <Button onClick={applyMapping}>Apply Mapping</Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold flex items-center gap-2"><Activity className="w-6 h-6" />Western Canada Operations Dashboard</h1>
        <p className="text-muted-foreground">AM/PM Sunrise & Sunset Report Analysis</p>
      </div>
      
      {renderNav()}
      {renderMappingDialog()}
      
      {activeTab === "overview" && renderOverview()}
      {activeTab === "forecast" && renderForecast()}
      {activeTab === "productivity" && renderProductivity()}
      {activeTab === "service" && renderServiceQuality()}
      {activeTab === "reliability" && renderReliability()}
      {activeTab === "upload" && renderUpload()}
      {activeTab === "settings" && renderSettings()}
    </div>
  );
}
