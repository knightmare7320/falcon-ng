// The requests whose answers are recorded in test/snapshots/<group>.json.
// The data is the seed data in mysql/dml, so the answers are stable.
//
// Chosen to cover every endpoint and every parameter (sort, filter, paging),
// full lists (where the sort order of every row is visible, which is where a
// database engine change shows up first), sites with many or no children, the
// map endpoints, and the shape of every kind of error response.

const QUERY = "orderBy=name&orderDir";
const page = (dir: "asc" | "desc", number: number, size: number) => `${QUERY}=${dir}&pageNumber=${number}&pageSize=${size}`;

// Sites that exercise different shapes (see the comments).
const SITES = [
  "CH03XC254", // typical site, has pictures
  "IN03XC045",
  "JA72XC025", // most BTS units (6)
  "SA13XC159", // most carriers (22)
  "AL33XC345", // most sectors (6)
  "111111111", // exists, but has no BTS, sectors or carriers
  "AL98XF001", // never modified and no timezone: the site page used to be blank for these
];

export const GROUPS: Record<string, string[]> = {
  lookups: [
    "/regions",
    "/l4Markets", "/l4Markets/1", "/l4Markets/3",
    "/l5Markets", "/l5Markets/1", "/l5Markets/17",
    "/orgClusters", "/orgClusters/1", "/orgClusters/35",
    "/mscs", "/mscs?equipmentVendorId=1", "/mscs?equipmentVendorId=13",
    "/bscs", "/bscs/70", "/bscs?equipmentVendorId=1", "/bscs/70?equipmentVendorId=1",
    "/site/siteTypes", "/site/repairPriorities", "/site/structureTypes", "/site/timezones",
  ],

  perf: [
    "/regions/perf",
    `/regions/perf?${page("desc", 1, 2)}`,
    `/regions/perf?${page("asc", 2, 2)}`,
    "/regions/perf?filterString=north&orderBy=name&orderDir=asc",
    "/regions/perf?filterString=zzzznomatch",

    "/l4Markets/perf/1",
    `/l4Markets/perf/3?${page("desc", 1, 3)}`,
    `/l4Markets/perf/3?${page("asc", 2, 3)}`,
    "/l4Markets/perf/3?filterString=a&orderBy=name&orderDir=asc",
    "/l4Markets/perf/3?filterString=zzzznomatch",

    "/l5Markets/perf/17",
    `/l5Markets/perf/1?${page("desc", 1, 3)}`,
    `/l5Markets/perf/1?${page("asc", 2, 3)}`,
    "/l5Markets/perf/1?filterString=a&orderBy=name&orderDir=asc",
    "/l5Markets/perf/1?filterString=zzzznomatch",

    "/orgClusters/perf/35",
    `/orgClusters/perf/1?${page("desc", 1, 3)}`,
    `/orgClusters/perf/1?${page("asc", 2, 3)}`,
    "/orgClusters/perf/1?filterString=a&orderBy=name&orderDir=asc",
    "/orgClusters/perf/1?filterString=zzzznomatch",

    "/sites/perf?type=orgClusterId&id=1",
    "/sites/perf?type=orgClusterId&id=1&orderBy=cascadeCode&orderDir=asc&pageNumber=1&pageSize=5",
    "/sites/perf?type=orgClusterId&id=1&orderBy=cascadeCode&orderDir=desc&pageNumber=1&pageSize=5",
    "/sites/perf?type=orgClusterId&id=1&orderBy=cascadeCode&orderDir=asc&pageNumber=2&pageSize=5",
    "/sites/perf?type=orgClusterId&id=1&filterString=bi99&orderBy=cascadeCode&orderDir=asc",
    "/sites/perf?type=orgClusterId&id=1&filterString=zzzznomatch",
    "/sites/perf?type=orgClusterId&id=177&pageNumber=1&pageSize=30",

    "/mscs/perf?orderBy=name&orderDir=asc&pageNumber=1&pageSize=5",
    "/mscs/perf?equipmentVendorId=1&pageSize=5",
    "/mscs/perf?filterString=a&pageSize=5",
    "/bscs/perf?pageSize=5",
    "/bscs/perf/70",
    "/bscs/perf?equipmentVendorId=1&pageSize=5",
  ],

  search: [
    "/search?q=CH03&pageNumber=1&pageSize=5",
    "/search?q=CH03&pageNumber=2&pageSize=5",
    "/search?q=CH03&pageNumber=1&pageSize=30",
    "/search?q=Fort&pageSize=5",
    "/search?q=zzzznomatch",
    "/search?q=",
    "/search",
  ],

  site: SITES.flatMap((code) => [
    `/site/${code}`, `/site/${code}/bts`, `/site/${code}/sectors`, `/site/${code}/carriers`, `/site/${code}/nearest`,
  ]),

  geo: [
    "/geo/bounds/sites?minLat=41.0&maxLat=41.1&minLng=-85.2&maxLng=-85.0",
    "/geo/bounds/sectors?minLat=41.0&maxLat=41.1&minLng=-85.2&maxLng=-85.0",
    "/geo/bounds/sites?minLat=41.9&maxLat=42.0&minLng=-87.85&maxLng=-87.75",
    "/geo/bounds/sectors?minLat=41.9&maxLat=42.0&minLng=-87.85&maxLng=-87.75",
    "/geo/bounds/sites?minLat=-10&maxLat=-9&minLng=0&maxLng=1", // nothing there
    "/geo/tile/sites/12/1048/1522",
    "/geo/tile/sectors/12/1048/1522",
    "/geo/json/sites/12/1048/1522",
    "/geo/tile/sites/12/1079/1534",
    "/geo/tile/sectors/12/1079/1534",
    "/geo/tile/sites/12/0/0", // empty tile
  ],

  // The shape of every kind of error answer: the message text is part of the contract.
  errors: [
    "/l4Markets/perf/999999",
    "/l5Markets/perf/999999",
    "/orgClusters/perf/999999",
    "/sites/perf?type=orgClusterId&id=999999",
    "/site/NOSUCHSITE",
    "/l4Markets/perf/abc",
    "/regions/perf?pageNumber=abc",
    "/regions/perf?pageSize=101",
    "/regions/perf?orderDir=sideways",
    `/search?q=${"a".repeat(51)}`,
    "/geo/bounds/sites?minLat=abc&maxLat=2&minLng=1&maxLng=2",
    "/geo/tile/sites/x/1/1",
    "/not/a/route",
  ],
};
