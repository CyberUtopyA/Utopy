import {projectUniversalProduct} from './universalProduct';
import {projectProductReality} from './productReality';

/** A cart selection, never an order or payment. Preserve seller and namespace. */
export function catalogCartItem(raw:any){
 const product=projectUniversalProduct(raw),reality=projectProductReality(raw);
 if(!product.available||!reality.availabilityKnown||reality.consultationOnly||product.finalPrice==null||product.finalPrice<=0)return null;
 const attrs=raw?.attrs||{};
 return {id:String(raw?.id||product.productId),nombre:product.title,imagen:product.image,price:product.finalPrice,unidad:attrs.unit||raw?.unidad||'u',qty:1,meta:{...raw?.meta,productId:product.productId,currency:product.currency,sellerNodeId:product.sellerNodeId,author:attrs.author,contact:attrs.contact,vendor:attrs.vendor,source:attrs.source,threadId:attrs.contact?.threadId||raw?.meta?.threadId}};
}
