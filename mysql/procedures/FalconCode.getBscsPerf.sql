DROP PROCEDURE IF EXISTS FalconCode.getBscsPerf;

DELIMITER $$
$$
CREATE PROCEDURE FalconCode.getBscsPerf (
   IN in_MSC_ID           INT,
   IN in_EQUIPMENT_VENDOR_ID INT,
   IN in_FILTER_STR  VARCHAR(50),
   IN in_ORDER_BY    VARCHAR(50),
   IN in_ORDER_DIR   VARCHAR(10),
   IN in_PAGE_NUMBER INT,
   IN in_PAGE_SIZE   INT
)
BEGIN  
   DECLARE v_OFFSET INT;

   SET in_PAGE_NUMBER = IFNULL(in_PAGE_NUMBER, 1);
   SET in_PAGE_SIZE   = IFNULL(in_PAGE_SIZE, 10);
  
   -- Calculate the offset
   SET v_OFFSET = (in_PAGE_NUMBER - 1) * in_PAGE_SIZE;

   SET in_MSC_ID = IFNULL(in_MSC_ID, -1);
   SET in_EQUIPMENT_VENDOR_ID = IFNULL(in_EQUIPMENT_VENDOR_ID, -1);
   SET in_FILTER_STR = lower(coalesce(trim(in_FILTER_STR), ''));  


   -- Header row: the MSC being browsed (empty when none was asked for) and how many
   -- BSCs match the filters. Always returns exactly one row, even when nothing matches.
   SELECT   (  SELECT a.name
               FROM   FalconData.Msc a
               WHERE  a.id = in_MSC_ID
            )            mscName
          , (  SELECT count(*)
               FROM   FalconData.Bsc b
               WHERE  (in_MSC_ID = -1              OR b.mscId             = in_MSC_ID)
               AND    (in_EQUIPMENT_VENDOR_ID = -1 OR b.equipmentVendorId = in_EQUIPMENT_VENDOR_ID)
               AND    lower(b.name) like CONCAT('%', in_FILTER_STR, '%')
            )            totalRowCount;
   
   SELECT   b.id   bscId
          , b.name bscName
          , v.id   equipmentVendorId
          , v.name equipmentVendorName
          , null   setupAttempts
          , null   primaryBlocks
          , null   accessFailures
          , null   successulCalls
          , null   primaryDrops
          , null   primaryErlangs
   FROM     FalconData.Bsc b
          , FalconData.EquipmentVendor v
   WHERE    b.equipmentVendorId = v.id
   AND      (in_MSC_ID = -1              OR b.mscId  = in_MSC_ID)
   AND      (in_EQUIPMENT_VENDOR_ID = -1 OR v.id  = in_EQUIPMENT_VENDOR_ID)
   AND      lower(b.name) like CONCAT('%', in_FILTER_STR, '%')

   ORDER BY case when in_ORDER_BY = 'name' and in_ORDER_DIR = 'asc'  then b.name end asc 
          , case when in_ORDER_BY = 'name' and in_ORDER_DIR = 'desc' then b.name end desc
          , b.name ASC
   LIMIT    in_PAGE_SIZE offset v_OFFSET;
END 
$$
DELIMITER ;

GRANT EXECUTE ON PROCEDURE FalconCode.getBscsPerf TO falcon;