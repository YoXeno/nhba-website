export function sundayDate(value:unknown):value is string {
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+"T12:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===value && date.getUTCDay()===0;
}

export function roundDate(firstSunday:string,week:number) {
  const date=new Date(firstSunday+"T12:00:00Z");
  date.setUTCDate(date.getUTCDate()+7*(week-1));
  return new Intl.DateTimeFormat("en-US",{timeZone:"UTC",dateStyle:"long"}).format(date);
}

export function chicagoToday(now=new Date()) {
  const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  return ["year","month","day"].map(type=>parts.find(p=>p.type===type)?.value).join("-");
}
