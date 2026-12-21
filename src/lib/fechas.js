const dos=n=>String(n).padStart(2,'0')
// Fecha local AAAA-MM-DD (toISOString usa hora UTC y despues de las 7pm en Colombia devuelve el dia siguiente)
export const isoLocal=(d=new Date())=>d.getFullYear()+'-'+dos(d.getMonth()+1)+'-'+dos(d.getDate())
export const aFecha=s=>s?new Date(String(s).length<=10?s+'T00:00:00':s):null
export function diasHasta(s,hoy=new Date()){if(!s)return null;const a=aFecha(s),b=new Date(hoy);a.setHours(0,0,0,0);b.setHours(0,0,0,0);return Math.round((a-b)/864e5)}
export function sumarMeses(s,n){const d=aFecha(s);const dia=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);const ult=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(dia,ult));return isoLocal(d)}
