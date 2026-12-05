DROP PROCEDURE IF EXISTS FalconCode.getSite;

DELIMITER $$
$$
CREATE PROCEDURE FalconCode.getSite(
   IN in_CASCADE_CODE VARCHAR(20)
)
BEGIN
   select s.id siteId
        , s.cascadeCode 
        , s.name siteName
        , s.siteTypeId
        , st.name            siteTypeName 
        , s.address
        , s.city 
        , s.state 
        , s.zipCode 
        , s.latitude 
        , s.longitude 
        , s.elevation 
        , s.structureTypeId
        , str.name           structureTypeName 
        , s.repairPriorityId
        , rp.name            repairPriorityName 
        , s.timezoneId
        , t.name             timezoneName 
        , l4.regionId
        , r.name             regionName  
        , l5.l4MarketId
        , l4.name            l4MarketName 
        , oc.l5MarketId
        , l5.name            l5MarketName 
        , s.orgClusterId
        , oc.name            orgClusterName
        , s.createdById 
        , TRIM(CONCAT(coalesce(uc.firstName,''), ' ', uc.lastName)) createdBy
        , s.createDate
        , TRIM(CONCAT(coalesce(uu.firstName,''), ' ', uu.lastName)) modifiedBy
        , s.modifiedDate
   from   FalconData.Site s
          join      FalconData.SiteType       st  on st.id  = s.siteTypeId
          join      FalconData.StructureType  str on str.id = s.structureTypeId
          join      FalconData.RepairPriority rp  on rp.id  = s.repairPriorityId
          left join FalconData.Timezone       t   on t.id   = s.timezoneId      -- optional
          join      FalconData.OrgCluster     oc  on oc.id  = s.orgClusterId
          join      FalconData.L5Market       l5  on l5.id  = oc.l5MarketId
          join      FalconData.L4Market       l4  on l4.id  = l5.l4MarketId
          join      FalconData.Region         r   on r.id   = l4.regionId
          join      FalconData.User           uc  on uc.id  = s.createdById
          left join FalconData.User           uu  on uu.id  = s.modifiedById    -- optional: never-modified sites
   where  s.cascadeCode = upper(trim(in_CASCADE_CODE));
END
$$
DELIMITER ;

GRANT EXECUTE ON PROCEDURE FalconCode.getSite TO falcon;