-- DEVELOPMENT SEED ONLY. Never run against production (see README: `supabase db reset` is local-only).
-- Users are created via Supabase Auth (see scripts/create-first-admin.ts); this file only seeds cars.
insert into cars (brand, model, name, year, license_plate, category_id, transmission, fuel_type, seats, color, daily_price,
                  description_th, description_en, features_th, features_en)
select v.brand, v.model, v.name, v.year, v.plate, (select id from car_categories where slug = v.cat), v.trans, v.fuel, v.seats, v.color, v.price,
       v.dth, v.den, v.fth::jsonb, v.fen::jsonb
from (values
  ('Toyota','Yaris Ativ','Toyota Yaris Ativ',2024,'DEV-1001','economy','auto','petrol',5,'White',1200,'รถประหยัดน้ำมัน เหมาะกับเดินทางในเมือง','Fuel-efficient city car','["เกียร์อัตโนมัติ","Bluetooth"]','["Automatic","Bluetooth"]'),
  ('Toyota','Camry','Toyota Camry',2024,'DEV-1002','sedan','auto','hybrid',5,'Black',2800,'ซีดานหรูหรา นั่งสบาย','Comfortable executive sedan','["ไฮบริด","เบาะหนัง"]','["Hybrid","Leather seats"]'),
  ('Toyota','Fortuner','Toyota Fortuner',2023,'DEV-1003','suv','auto','diesel',7,'Grey',3200,'เอสยูวี 7 ที่นั่ง','7-seat SUV','["7 ที่นั่ง","4WD"]','["7 seats","4WD"]'),
  ('Toyota','Alphard','Toyota Alphard',2023,'DEV-1004','mpv','auto','hybrid',7,'Pearl',6500,'รถตู้หรู VIP','Luxury VIP van','["เบาะ Captain","ประตูไฟฟ้า"]','["Captain seats","Power doors"]')
) as v(brand,model,name,year,plate,cat,trans,fuel,seats,color,price,dth,den,fth,fen);

-- DEV ONLY: sample public contact details (production: edit via admin content management)
insert into website_settings(key, value, is_public) values
 ('contact', '{"phone":"081-234-5678","email":"hello@example.com","line":"@haupcar","address_th":"123 ถนนตัวอย่าง กรุงเทพมหานคร 10100","address_en":"123 Example Road, Bangkok 10100","hours_th":"ทุกวัน 08:00 - 20:00","hours_en":"Daily 08:00 - 20:00"}', true)
on conflict (key) do nothing;
