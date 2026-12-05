// Owner decision (see steering): reads stay anonymous-accessible. If a read is
// ever deliberately tightened, move it out of this list in the same commit.
// Every GET endpoint the API exposes, with example values that pass validation.
export const PUBLIC_READS = [
  "/regions", "/regions/perf",
  "/l4Markets", "/l4Markets/1", "/l4Markets/perf/1",
  "/l5Markets", "/l5Markets/1", "/l5Markets/perf/1",
  "/orgClusters", "/orgClusters/1", "/orgClusters/perf/1",
  "/mscs", "/mscs/perf",
  "/bscs", "/bscs/9", "/bscs/perf", "/bscs/perf/9",
  "/sites/perf?type=orgClusterId&id=1",
  "/search?q=CH03",
  "/geo/bounds/sites?minLat=1&maxLat=2&minLng=1&maxLng=2",
  "/geo/bounds/sectors?minLat=1&maxLat=2&minLng=1&maxLng=2",
  "/geo/tile/sites/1/1/1", "/geo/tile/sectors/1/1/1", "/geo/json/sites/1/1/1",
  "/site/siteTypes", "/site/repairPriorities", "/site/structureTypes", "/site/timezones",
  "/site/CH03XC254", "/site/CH03XC254/bts", "/site/CH03XC254/sectors",
  "/site/CH03XC254/carriers", "/site/CH03XC254/nearest",
];
