-- The ten built-in sample photos on cdn.stocksnap.io (0406, 0428) can't be downloaded by the API Worker: StockSnap
-- refuses requests from Cloudflare Workers, so "Add default sample" stopped on them (DATA-MODEL §7.2). Each moves
-- to a CC0 photo on rawpixel, which the Worker reads; the two kids products with no fitting free photo take the
-- names of the ones they get, as 0428's did. Nothing destructive. Re-runnable.

-- One row at a time: an update joined to several rows for the same target applies only one of them.
do $$
declare p record;
begin
  for p in select * from (values
    ('general', ',https://cdn.stocksnap.io/img-thumbs/960w/FY87BH4RPX.jpg,', ',https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvdXB3azYxODAyODA2LXdpa2ltZWRpYS1pbWFnZS1rb3dreHE4dy5qcGc.jpg,'),
    ('watches', ',https://cdn.stocksnap.io/img-thumbs/960w/IVZDQN85VY.jpg,', ',https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIzLTA0L2JzMTMwNy1pbWFnZS5qcGc.jpg,'),
    ('watches', ',https://cdn.stocksnap.io/img-thumbs/960w/DKVAIXCFQN.jpg,', ',https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvdXB3azYyMjk4ODI3LXdpa2ltZWRpYS1pbWFnZS1rb3dydzc4bi5qcGc.jpg,'),
    ('beverages', ',https://cdn.stocksnap.io/img-thumbs/960w/2WTD0XFFSD.jpg,', ',https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHgxMzQ5MjExLWltYWdlLWt3dncwdzI2LmpwZw.jpg,'),
    ('baby_kids', 'kids-checked-shirt,Kids Checked Shirt,"Kids Checked Shirt: a sample product to show how your shop looks. Change its photo, price and details, or remove it.",yes,BK-04,399.00,10,https://cdn.stocksnap.io/img-thumbs/960w/UAEPAHPQRK.jpg,Kids Checked Shirt,', 'kids-orange-t-shirt,Kids Orange T-Shirt,"Kids Orange T-Shirt: a sample product to show how your shop looks. Change its photo, price and details, or remove it.",yes,BK-04,399.00,10,https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvLWEwMTAtbWFya3Vzcy0wMTQzLmpwZw.jpg,Kids Orange T-Shirt,'),
    ('baby_kids', 'kids-denim-dungaree,Kids Denim Dungaree,"Kids Denim Dungaree: a sample product to show how your shop looks. Change its photo, price and details, or remove it.",yes,BK-05,999.00,10,https://cdn.stocksnap.io/img-thumbs/960w/37816BB9BB.jpg,Kids Denim Dungaree,', 'baby-booties,Baby Booties,"Baby Booties: a sample product to show how your shop looks. Change its photo, price and details, or remove it.",yes,BK-05,999.00,10,https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcGQxMDktcGR2aW50YWdlY2xvdGgwMDAwNy1pbWFnZS5qcGc.jpg,Baby Booties,'),
    ('books_stationery', ',https://cdn.stocksnap.io/img-thumbs/960w/Z8EF7IZ8OR.jpg,', ',https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL3B4NzkzMTIzLWltYWdlLWt3dnYwYnlmLmpwZw.jpg,'),
    ('cameras_photography', ',https://cdn.stocksnap.io/img-thumbs/960w/TMLML1EO09.jpg,', ',https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvLWEwMTAtbWFya3Vzcy0wMjcxLmpwZw.jpg,'),
    ('tools_hardware', ',https://cdn.stocksnap.io/img-thumbs/960w/F91K0WLE2D.jpg,', ',https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA1L2pvYjczMC0wMzctdi5qcGc.jpg,')
  ) as v (category_key, find, found) loop
    update store_category_default_sample d set file = replace(d.file, p.find, p.found)
    from store_category c where c.id = d.category_id and c.key = p.category_key;
  end loop;
end $$;

update store_category_default_sample d set collection_photos = jsonb_set(d.collection_photos, '{Kids Clothing}', to_jsonb('https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvLWEwMTAtbWFya3Vzcy0wMTQzLmpwZw.jpg'::text))
from store_category c where c.id = d.category_id and c.key = 'baby_kids' and d.collection_photos ? 'Kids Clothing';
