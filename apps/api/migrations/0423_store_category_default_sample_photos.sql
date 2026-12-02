-- Photos for the theme categories' built-in samples (DATA-MODEL §7.2): the ten products 0406 left without one, five
-- whose photo showed something else, and a photo per collection ("Add default sample" copies it once, as a product's).
-- Each photo is CC0 or public domain, from Openverse. Adds one column with a default; nothing destructive. Re-runnable.
alter table store_category_default_sample add column if not exists collection_photos jsonb not null default '{}'
  check (jsonb_typeof(collection_photos) = 'object');

-- One row at a time: an update joined to several rows for the same target applies only one of them.
do $$
declare p record;
begin
  for p in select * from (values
    ('fashion_apparel', ',FA-02,1499.00,10,,,Men', ',FA-02,1499.00,10,https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvbnMyMTc3OS1pbWFnZS1rd3lydWw3ZS5qcGc.jpg,Slim Fit Denim Jeans,Men'),
    ('fashion_apparel', ',FA-05,1199.00,10,,,Women', ',FA-05,1199.00,10,https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTEyL2FpYzM0Nzg0LWltYWdlLmpwZw.jpg,Cotton Kurta,Women'),
    ('jewelry', ',J-02,1299.00,10,,,Necklaces & Earrings', ',J-02,1299.00,10,https://live.staticflickr.com/65535/55501057831_4701873b5c_b.jpg,Gold Hoop Earrings,Necklaces & Earrings'),
    ('beauty_personal_care', ',BPC-03,549.00,10,,,Skincare', ',BPC-03,549.00,10,https://live.staticflickr.com/65535/33884380108_96bb3d2b3b_b.jpg,Clay Face Mask,Skincare'),
    ('home_living', ',HL-02,2499.00,10,,,Decor', ',HL-02,2499.00,10,https://pd.w.org/2026/10/6266adfe86d7aa419.73376726-1536x2048.jpg,Wall Mirror,Decor'),
    ('home_living', ',HL-03,1799.00,10,,,Decor', ',HL-03,1799.00,10,https://live.staticflickr.com/65535/51305584122_a880dba7b5_b.jpg,Table Lamp,Decor'),
    ('food_grocery', ',FG-05,249.00,10,,,Snacks', ',FG-05,249.00,10,https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHg4NTI4MjQtaW1hZ2Uta3d2eGRqdjIuanBn.jpg,Dark Chocolate Bar,Snacks'),
    ('food_grocery', ',FG-06,399.00,10,,,Snacks', ',FG-06,399.00,10,https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHg5MDAwNTktaW1hZ2Uta3d2eGVuYnUuanBn.jpg,Granola Mix,Snacks'),
    ('electronics_gadgets', ',EG-02,2499.00,10,,,Audio', ',EG-02,2499.00,10,https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL2JzNDg4LWltYWdlLWt3dng1MG1kLmpwZw.jpg,Bluetooth Speaker,Audio'),
    ('electronics_gadgets', ',EG-04,1499.00,10,,,Accessories', ',EG-04,1499.00,10,https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHgxNTk1NjIwLWltYWdlLWt3dnZyZmdjLmpwZw.jpg,Power Bank,Accessories'),
    ('fashion_apparel', ',FA-03,1299.00,10,https://live.staticflickr.com/65535/55233377565_7cc4ae1bcb_b.jpg,', ',FA-03,1299.00,10,https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZnJ3aGl0ZV9zaGlydF9icmlnaHRfY2xvdGhlcy1pbWFnZS1reWJjZGJiOS5qcGc.jpg,'),
    ('fashion_apparel', ',FA-06,1599.00,10,https://live.staticflickr.com/65535/48994102266_c77d7621e0_b.jpg,', ',FA-06,1599.00,10,https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvdXB3azYxODQ3OTQ4LXdpa2ltZWRpYS1pbWFnZS1rb3drdGQyci5qcGc.jpg,'),
    ('beauty_personal_care', ',BPC-01,699.00,10,https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA3L21pYTE3MDE2LWltYWdlLmpwZw.jpg,', ',BPC-01,699.00,10,https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHg2MzQ3NjAtaW1hZ2Uta3d5b3lhOTcuanBn.jpg,'),
    ('beauty_personal_care', ',BPC-04,449.00,10,https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA1L2pvYjcyOS0wMDEtdi5qcGc.jpg,', ',BPC-04,449.00,10,https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZmw0ODMwNzY0MDYwMS1pbWFnZS1reWNpeHA3Zi5qcGc.jpg,'),
    ('beauty_personal_care', ',BPC-05,199.00,10,https://live.staticflickr.com/65535/51385907781_e7d46fd3d2_b.jpg,', ',BPC-05,199.00,10,https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHg2NjI2OTUtaW1hZ2Uta3d5b3c0cmcuanBn.jpg,')
  ) as v (category_key, find, found) loop
    update store_category_default_sample d set file = replace(d.file, p.find, p.found)
    from store_category c where c.id = d.category_id and c.key = p.category_key;
  end loop;
end $$;

update store_category_default_sample d set collection_photos = p.photos
from store_category c, (values
  ('fashion_apparel', '{"Men": "https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIzLTA3L2xhY21hMjEzODUwLWltYWdlLmpwZw.jpg",
    "Women": "https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA0L3Vwd2s2MTgzNzIzNS13aWtpbWVkaWEtaW1hZ2Uta293cHcwNjQuanBn.jpg"}'::jsonb),
  ('jewelry', '{"Necklaces & Earrings": "https://pd.w.org/2023/11/365654b670966e6e1.05428148-2048x1152.jpg",
    "Rings & Bracelets": "https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvc3YxMjEyMjgtaW1hZ2Uta3d2dWlnY2ouanBn.jpg"}'),
  ('beauty_personal_care', '{"Skincare": "https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL2ZyaHlnaWVuZV9jbGVhbmxpbmVzc19za2luY2FyZV84NzA3NjMtaW1hZ2Uta3oyZTQ4amguanBn.jpg",
    "Hair & Body": "https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvdXB3azYyMDUzNzg5LXdpa2ltZWRpYS1pbWFnZS1rb3dqaTNoZi5qcGc.jpg"}'),
  ('home_living', '{"Decor": "https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA0L3Vwd2s2MjI5ODQ2Ni13aWtpbWVkaWEtaW1hZ2Uta293bW9kOGQuanBn.jpg",
    "Textiles": "https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHgxMTM3NjIyLWltYWdlLWt3eXI1Zm43LmpwZw.jpg"}'),
  ('food_grocery', '{"Pantry": "https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHgxMTU5MDU3LWltYWdlLWt3dnc4ZTE2LmpwZw.jpg",
    "Snacks": "https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZnJzbmFja19zbmFja2luZ19wb3RhdG9fZm9vZF8wLWltYWdlLWt5Y2ZneGV4LmpwZw.jpg"}'),
  ('electronics_gadgets', '{"Audio": "https://live.staticflickr.com/3387/3605234342_1c6d0f4dd8_b.jpg",
    "Accessories": "https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHgxNTk1MTcwLWltYWdlLWt3dnhxcmFnLmpwZw.jpg"}')
) as p (category_key, photos)
where c.id = d.category_id and c.key = p.category_key;
