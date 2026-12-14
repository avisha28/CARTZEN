const photo = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=80`;

export const seedCategories = [
  ['Electronics','electronics','1498049794561-7780e7231661'], ['Clothing','clothing','1483985988355-763728e1935b'],
  ['Footwear','footwear','1542291026-7eec264c27ff'], ['Accessories','accessories','1523275335684-37898b6baf30'],
  ['Home & Kitchen','home-kitchen','1556911220-bff31c812dba'], ['Beauty & Personal Care','beauty','1596462502278-27bfdc403348'],
  ['Books','books','1507842217344-583bb7270b66'], ['Sports & Fitness','sports-fitness','1461896836934-ffe607ba8211'],
  ['Grocery','grocery','1542838132-92c53300491e'],
].map(([name,code,image], index) => ({ id:index+1, name, code, description:`Everyday ${name.toLowerCase()} picks.`, image_url:photo(image) }));

const rows = [
  ['Apple iPhone 16','Apple',69900,10,18,'Electronics','1636462061046-33ffdc7a0993'],
  ['Sony WH-CH520 Headphones','Sony',4490,20,24,'Electronics','1505740420928-5e560c06d30e'],
  ['Mens Casual Shirt','Roadster',1499,35,22,'Clothing','1596755094514-f87e34085b2c'],
  ['Womens Floral Dress','Aurelia',2499,30,16,'Clothing','1595777457583-95e059d581b8'],
  ['Mens Casual Loafers','Red Tape',2799,30,15,'Footwear','1552346154-21d32810aba3'],
  ['Nike Revolution Running Shoes','Nike',4995,15,20,'Footwear','1542291026-7eec264c27ff'],
  ['UV Protection Sunglasses','Fastrack',1499,30,30,'Accessories','1511499767150-a48a237f0083'],
  ['Noise ColorFit Smartwatch','Noise',3999,25,14,'Accessories','1523275335684-37898b6baf30'],
  ['Prestige Mixer Grinder','Prestige',3499,15,12,'Home & Kitchen','1570222094114-d054a817e56b'],
  ['Vitamin C Face Serum','Minimalist',699,20,32,'Beauty & Personal Care','1608248543803-ba4f8c70ae0b'],
  ['Atomic Habits','James Clear',599,15,40,'Books','1544947950-fa07a98d237f'],
  ['Yoga Mat 6mm','Boldfit',899,25,28,'Sports & Fitness','1575052814086-f385e2e2ad1b'],
  ['Premium Basmati Rice 5kg','India Gate',699,8,35,'Grocery','1586201375761-83865001e31c'],
  ['Bajaj Electric Kettle','Bajaj',1299,20,19,'Home & Kitchen','1602143407151-7111542de6e8'],
  ['Womens Comfort Sandals','Bata',1299,25,11,'Footwear','1562273138-f46be4ebdf33'],
].map(([name,brand,price,discount_percent,stock,category,image], index) => ({
  id:index+1, name, brand, description:`${name} from ${brand}. A quality everyday pick with dependable performance and great value.`,
  category:seedCategories.find((item)=>item.name===category), price:String(price), selling_price:(price*(100-discount_percent)/100).toFixed(2),
  discount_percent, stock, image:photo(image), rating:4.1+(index%8)/10, review_count:index%5,
  popularity:50-index, is_featured:index<6, is_active:true, image_url:photo(image), created_at:new Date(Date.now()-index*86400000).toISOString(),
}));

export const seedProducts = rows;

export function initialSeedState() {
  const first = seedProducts[0];
  const delivered = {
    id:1, user_id:'demo-customer', date:new Date(Date.now()-5*86400000).toISOString(), status:'Delivered', payment_status:'Paid (demo)',
    total:first.selling_price, address:'12 Demo Lane, Bengaluru, Karnataka 560001',
    items:[{id:1, product:first, quantity:1, unit_price:first.selling_price, subtotal:first.selling_price}],
    payment:{method:'UPI',status:'Paid (demo)'},
    delivery:{tracking_number:'DEMO-CZ-1042',status:'Delivered',partner:'CARTZEN Delivery',events:[{status:'Delivered',note:'Your parcel arrived. Enjoy your good find.'}]},
  };
  return {
    products:seedProducts, categories:seedCategories, user:null,
    cart:[{id:1,product:seedProducts[2],quantity:1,unit_price:seedProducts[2].selling_price,subtotal:seedProducts[2].selling_price}],
    wishlistIds:[seedProducts[3].id], addresses:[], orders:[delivered],
    reviews:[{id:1,user_id:'demo-customer',product_id:first.id,rating:5,title:'A lovely everyday find',body:'Exactly what I hoped for. Great value and a smooth delivery.',customer:'Asha',date:delivered.date}],
    nextId:20,
  };
}
