import {projectUniversalProduct} from './universalProduct';
export type CheckoutCartLine={id:string;nombre:string;qty:number;unitPrice:number;meta?:any;product:any};
export function reviewCheckoutCart(lines:CheckoutCartLine[]){
 if(!lines.length)throw new Error('El carrito está vacío.');
 const first=projectUniversalProduct(lines[0].product);
 for(const line of lines){const view=projectUniversalProduct(line.product);if(!view.available||!view.sellerNodeId||view.sellerNodeId!==first.sellerNodeId||view.currency!==first.currency||!Number.isInteger(line.qty)||line.qty<1||!Number.isFinite(line.unitPrice)||line.unitPrice<=0||view.finalPrice!==line.unitPrice||(view.stock!=null&&line.qty>view.stock))throw new Error('Revisá disponibilidad, cantidades y precios del carrito.');}
 return {total:lines.reduce((sum,line)=>sum+line.qty*line.unitPrice,0),items:lines.map(line=>({productId:line.meta?.productId||line.product.productId||line.id,qty:line.qty,price:line.unitPrice,basePrice:line.unitPrice,modifiers:[]}))};
}
