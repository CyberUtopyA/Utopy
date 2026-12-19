const fold=s=>String(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export function matchesServiceNeed(query,source){
 const q=fold(query), text=fold(source);
 if(/\b(aprender|crear|criar|curso|learn)\b/.test(q))return;
 if(/renovar|tasacion|(?:cambiar|trocar).*(celular|telefone|iphone)|trade.in/.test(q))return /tasacion|renova.*celular|trade.in|parte de pago/.test(text);
 if(/no carga|nao carrega|no enciende|nao liga|(?:pantall?a|tela).*(rota|quebrada)|rompi.*pantall?a|(?:repar|arregl|consert).*(celul[ar]+|iphone|telefone)/.test(q))return /servicio tecnico|assistencia tecnica|(?:repar|consert|arregl).*(celular|pantalla|iphone|carga|telefone)/.test(text);
 if(/comprar|buy/.test(q)&&/iphone/.test(q))return !/funda|capa |protector|reparacion|cargador/.test(text)&&text.includes(q.match(/iphone(?:\s*\d+)?/)[0]);
 if(/\b(cejas?|sejas|sobrancelhas?|brow[s]?|brou|henna)\b/.test(q))return /ceja|sobrancelha|brow|henna/.test(text);
 if(/\braquel nails\b/.test(q))return /\braquel nails\b/.test(text);
 if(/\b(unas|unhas|nails|manicur[ae]|pedicur[ae]|nail art)\b/.test(q))return /\b(unas|unhas|nails|manicur[ae]|pedicur[ae]|nail art)\b/.test(text);
 if(/cort.*(pelo|cabello|cabelo)|haircut/.test(q))return /peluquer|barber|cabeleireir|corte de pelo/.test(text);
 if(/\bspa\b/.test(q))return /\bspa\b/.test(text);
}
