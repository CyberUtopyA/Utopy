import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
try{
 const {reviewCheckoutCart}=await vite.ssrLoadModule('/src/mt/cartCheckout.ts');
 const {catalogCartItem}=await vite.ssrLoadModule('/src/mt/catalogCart.ts');
 const {useCartStore}=await vite.ssrLoadModule('/src/components/cardstore.tsx');
 const raw={id:'product:test',kind:'mt:producto',attrs:{nombre:'Producto real',price:25000,available:true,sellerNodeId:'node:seller',contact:{threadId:'thread:real'}},meta:{ns:'node:seller',token:{address:'0x123',decimals:18}}};
 const lines=['a','b'].map((id,index)=>({id,nombre:id,qty:index+1,unitPrice:25000,product:{...raw,id}}));const review=reviewCheckoutCart(lines);assert.equal(review.total,75000);assert.equal(review.items.length,2);assert.equal(review.items[1].qty,2);assert.throws(()=>reviewCheckoutCart([{...lines[0],qty:0}]));assert.throws(()=>reviewCheckoutCart([{...lines[0],unitPrice:1}]));assert.throws(()=>reviewCheckoutCart([lines[0],{...lines[1],product:{...raw,attrs:{...raw.attrs,sellerNodeId:'another'}}}]));
 const item=catalogCartItem(raw);assert(item);assert.equal(item.price,25000);assert.equal(item.meta.sellerNodeId,'node:seller');assert.equal(item.meta.ns,'node:seller');assert.equal(item.meta.threadId,'thread:real');assert.equal(item.meta.token.address,'0x123');
 useCartStore.getState().clearCart();useCartStore.getState().addToCart(item);useCartStore.getState().addToCart(item);assert.equal(useCartStore.getState().cart[0].qty,2);
 useCartStore.getState().addToCart({...item,meta:{...item.meta,ns:'node:other'}});assert.equal(useCartStore.getState().cart.length,2);
 for(const attrs of [{available:false},{available:true,stock:0},{available:true,status:'quote_only'},{available:true,saleEnabled:false},{available:true,price:null}])assert.equal(catalogCartItem({...raw,attrs:{...raw.attrs,...attrs}}),null);
 assert.equal(catalogCartItem({...raw,attrs:{nombre:'Sin stock declarado',price:25000}}),null);
 useCartStore.getState().clearCart();console.log('OK: actual cart selection preserves price, seller, token, namespace and conversation; repeated adds increment quantity; unavailable, contradictory, quote-only, unknown stock and unpriced products cannot be added. No purchase or payment executed.');
}finally{await vite.close();}
