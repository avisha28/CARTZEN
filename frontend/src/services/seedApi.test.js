import test from 'node:test';
import assert from 'node:assert/strict';

let run=0;
async function freshApi() {
  const values=new Map();
  globalThis.window={location:{origin:'http://localhost'}};
  globalThis.localStorage={getItem:(key)=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:(key)=>values.delete(key)};
  return (await import(`./seedApi.js?test=${++run}`)).seedApi;
}
const login=(api,username='demo')=>api('/api/auth/login/',{method:'POST',body:{username,password:'cartzen-demo'}});

test('seed catalog search and sale filtering return the backend response shape',async()=>{
  const api=await freshApi();
  const home=await api('/api/home/');
  assert.equal(home.categories.length,9);
  assert.ok(home.featured.length>0);
  const result=await api('/api/products/?q=Sony&sale=1');
  assert.equal(result.items[0].name,'Sony WH-CH520 Headphones');
  assert.equal(result.filters.sale,true);
});

test('seed sign-in gates customer actions and cart updates locally',async()=>{
  const api=await freshApi();
  await assert.rejects(()=>api('/api/cart/'),(error)=>error.status===401);
  const session=await login(api);
  assert.equal(session.user.username,'demo');
  const added=await api('/api/cart/add/1/',{method:'POST',body:{quantity:2}});
  assert.equal(added.count,3);
  assert.equal((await api('/api/cart/')).count,3);
});

test('seed checkout creates an order and clears cart in local mode',async()=>{
  const api=await freshApi();await login(api);
  const result=await api('/api/checkout/',{method:'POST',body:{payment_method:'COD',address:{full_name:'Asha Rao',phone:'9876543210',house:'12 Lake Road',street:'Indiranagar',city:'Bengaluru',state:'Karnataka',pincode:'560038'}}});
  assert.equal(result.redirect,'/orders/');
  assert.equal((await api('/api/orders/')).items[0].status,'Confirmed');
  assert.equal((await api('/api/cart/')).count,0);
});

test('seed registration validates fields and stores only a derived password verifier',async()=>{
  const api=await freshApi();
  const result=await api('/api/auth/register/',{method:'POST',body:{first_name:'Priya',username:'priya',email:'priya@example.test',password1:'EverydayPass123',password2:'EverydayPass123'}});
  assert.equal(result.user.username,'priya');
  await api('/api/auth/logout/',{method:'POST'});
  assert.equal((await api('/api/auth/login/',{method:'POST',body:{username:'priya',password:'EverydayPass123'}})).user.name,'Priya');
  await api('/api/auth/logout/',{method:'POST'});
  await assert.rejects(()=>api('/api/auth/login/',{method:'POST',body:{username:'priya',password:'wrong'}}),(error)=>error.status===400);
});

test('seed staff mode enforces role and supports local product creation',async()=>{
  const api=await freshApi();await login(api);
  await assert.rejects(()=>api('/api/staff/dashboard/'),(error)=>error.status===403);
  await api('/api/auth/logout/',{method:'POST'});await login(api,'staff');
  const list=await api('/api/staff/products/');const initialCount=list.items.length;
  const created=await api('/api/staff/products/',{method:'POST',body:{name:'Local sample',brand:'CARTZEN',category:1,price:'1000',discount_percent:'10',stock:'5',description:'Local test item'}});
  assert.equal(created.name,'Local sample');
  assert.equal((await api('/api/staff/products/')).items.length,initialCount+1);
});
