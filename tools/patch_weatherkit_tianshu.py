#!/usr/bin/env python3
"""
patch_weatherkit_tianshu.py — Deterministic, idempotent Tianshu-Yufeng enhancer for NSRingo/WeatherKit v4.x bundles.

Reads clean unpatched upstream bundles from scripts/weatherkit/upstream/{request,response}.bundle.js
and writes deterministic patched bundles to scripts/weatherkit/{request,response}.bundle.js.

Fixes 7 upstream gaps for iOS 26/27 + Taiwan Region (zh-Hant-TW) + Mainland China GPS:
1. Accurate coordinate geofencing (resolveGeoCountry): fixes Taiwan-region iPhones sending country=TW (or rewritten country=US)
   for Shenzhen/Mainland coordinates, with sub-kilometer coastal precision at Shenzhen Bay, Dapeng Guanhu, Xiamen Dadeng, and Zhuhai Wanzai.
2. Zero-token Hybrid Real-Time Ground Station + CAMS AQI Engine (WAQI Nearest Station + Open-Meteo CAMS): fixes Caiyun built-in token
   returning "缺数据" (obs_time=0) and QWeather built-in token returning HTTP 403, inverting WAQI 2012 EPA PM2.5 server IAQI back to
   exact physical µg/m³ before computing authentic 2024 US EPA InstantCast AQI (0-500), primary pollutant, and 24h-ago US AQI comparison.
3. Fixes InjectComparison dead-code branch when currentIndexProvider="Calculate" + Algorithm="WAQI_InstantCast_US".
4. Hard-locks US EPA Standard (WAQI_InstantCast_US) + global scale replacement + ReplaceWhenCurrentChange=true as built-in defaults.
5. Unlocks all 22 Apple WeatherKit capabilities across /api/v1|v2|v3/availability/.
6. Upgrades outgoing /api/v1|v2|v3/weather/ requests to lift country=CN server geo-censoring and auto-request unlocked card datasets.
7. Adds HTTP/2 :path/:authority URL reconstruction and empty-$request.url $done({}) crash protection for Loon >2KB URL edge cases.
"""
import os, subprocess

REPO_AD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UPSTREAM_REQ_PATH = os.path.join(REPO_AD, "scripts", "weatherkit", "upstream", "request.bundle.js")
UPSTREAM_RESP_PATH = os.path.join(REPO_AD, "scripts", "weatherkit", "upstream", "response.bundle.js")
REQ_PATH = os.path.join(REPO_AD, "scripts", "weatherkit", "request.bundle.js")
RESP_PATH = os.path.join(REPO_AD, "scripts", "weatherkit", "response.bundle.js")
MARKER = "/* TIANSHU_WEATHERKIT_V4_1_1 */"

GEO_HELPER_JS = """globalThis.__tianshuGeoCountry=function(lat,lon,ctry,body){
const aqScale=body?.airQuality?.scale||"";
if(aqScale.startsWith("HJ6332012"))return"CN";
if(body?.locationInfo?.countryCode)return String(body.locationInfo.countryCode).toUpperCase();
const prov=body?.weatherAlerts?.metadata?.providerName||body?.currentWeather?.metadata?.providerName||"";
if(["国家预警信息发布中心","國家預警信息發布中心","National Early Warning Center","中国气象局","中國氣象局"].includes(prov))return"CN";
const la=Number(lat),lo=Number(lon);
if(!Number.isFinite(la)||!Number.isFinite(lo))return ctry;
if((la>=21.8&&la<=25.4&&lo>=119.3&&lo<=122.1)||(la>=24.38&&la<=24.53&&lo>=118.28&&lo<=118.52&&!(la>24.505&&lo<118.39))||(la>=25.9&&la<=26.4&&lo>=119.85&&lo<=120.55)||(la>=20.65&&la<=20.75&&lo>=116.7&&lo<=116.92))return"TW";
if(la>=22.10&&la<=22.216&&lo>=113.536&&lo<=113.60)return"MO";
if(la>=22.13&&lo>=113.82&&lo<=114.45){
const hkTop=lo<113.96?22.465:lo<114.03?22.495:lo<114.08?22.515:lo<114.15?22.529:lo<114.23?22.553:lo<114.33?22.558:22.548;
if(la<=hkTop)return"HK";
}
if(body?.airQuality?.scale&&!aqScale.startsWith("HJ6332012")&&Array.isArray(body?.airQuality?.pollutants)&&body.airQuality.pollutants.length>0)return ctry;
if(la>=18.15&&la<=53.56&&lo>=73.5&&lo<=135.05){
if(lo>=124.2&&la<39.8)return ctry;
if(lo>=122.9&&la<31.0)return ctry;
if(la<21.45&&lo<108.1)return ctry;
if(la<22.75&&lo<106.7&&!(la>=21.15&&lo>=99.9&&lo<=102.1))return ctry;
if(la<28.0&&lo<97.0)return ctry;
if(la>49.2&&lo<115.0)return ctry;
if(lo<87.3&&la>47.3)return ctry;
if(lo<79.0&&la<35.5)return ctry;
if(!ctry||["CN","TW","HK","MO","US"].includes(String(ctry).toUpperCase()))return"CN";
}
return ctry;
};""".replace("\n", "")

ALL_SCALES_REPLACE = '["HJ6332012","EPA_NowCast","EU.EAQI","UBA","CA.AQHI","HK.AQHI","CN.AQHI","KR.CAI","SG.NEA","DAQI","FR.ATMO","NAQI","AT.AQI","BE.BelAQI","CZ.AQI","NL.LKI","ICARS","CH.KBI","ES.MITECO","IE.AQIH"]'
ALL_AVAILABILITY_V2 = '["airQuality","currentWeather","forecastDaily","forecastHourly","forecastPeriodic","historicalComparisons","trendComparison","weatherChanges","weatherChange","forecastHighlights","forecastNextHour","forecastPrecipitation","forecastSnowfall","weatherMaps","weatherAlerts","weatherAlertNotifications","severeWeather","tideEvents","marineForecast","news","weatherEvents","locationInfo"]'

def apply_common_defaults(src, label):
    assert 'Replace:["HJ6332012"]' in src, f"[{label}] Missing Index.Replace anchor"
    src = src.replace('Replace:["HJ6332012"]', f'Replace:{ALL_SCALES_REPLACE}', 1)
    assert 'ReplaceWhenCurrentChange:!1' in src, f"[{label}] Missing ReplaceWhenCurrentChange anchor"
    src = src.replace('ReplaceWhenCurrentChange:!1', 'ReplaceWhenCurrentChange:!0', 1)
    assert 'Algorithm:"EU_EAQI"' in src, f"[{label}] Missing Algorithm EU_EAQI anchor"
    src = src.replace('Algorithm:"EU_EAQI"', 'Algorithm:"WAQI_InstantCast_US"', 1)
    old_avail = 'v2:["airQuality","currentWeather","forecastDaily","forecastHourly","forecastPeriodic","historicalComparisons","weatherChanges","forecastNextHour","weatherAlerts","weatherAlertNotifications","news"]'
    assert old_avail in src, f"[{label}] Missing Availability.v2 anchor"
    src = src.replace(old_avail, f'v2:{ALL_AVAILABILITY_V2}', 1)
    return src

def patch_request(src):
    assert "TIANSHU_WEATHERKIT" not in src, "[REQ] Upstream base must be clean unpatched bundle"
    src = MARKER + GEO_HELPER_JS + src
    src = apply_common_defaults(src, "REQ")

    # 0. HTTP/2 :path/:authority URL reconstruction & empty-URL $done({}) protection
    old_ee = 'async function ee(t){let a;const s=new URL(t.url);'
    assert old_ee in src, "[REQ] Missing async function ee(t) anchor"
    new_ee = (
        'async function ee(t){let a;'
        'if(!t?.url){const _p=t?.headers?.[":path"]||t?.headers?.[":Path"]||"",_h=t?.headers?.[":authority"]||t?.headers?.Host||t?.headers?.host||"weatherkit.apple.com";'
        'if(!_p)return{$request:{},$response:void 0};t.url=`https://${_h}${_p.startsWith("/")?_p:"/"+_p}`;}'
        'const s=new URL(t.url);'
    )
    src = src.replace(old_ee, new_ee, 1)

    old_finally_undef = 'case"undefined":n($request);break;'
    assert old_finally_undef in src, "[REQ] Missing finally undefined anchor"
    src = src.replace(old_finally_undef, 'case"undefined":n($request?.url?$request:{});break;', 1)

    # 1. Resolve true geographic country in parseWeatherKitURL (jt)
    old_parse_ret = 'return e.info("✅ parseWeatherKitURL"'
    assert old_parse_ret in src, "[REQ] Missing parseWeatherKitURL return anchor"
    src = src.replace(
        old_parse_ret,
        'i.country=globalThis.__tianshuGeoCountry(i.latitude,i.longitude,i.country);' + old_parse_ret,
        1,
    )

    # 2. Strip If-Modified-Since alongside If-None-Match, lift country=CN geo-censoring on availability & v1/v2/v3 weather, and auto-expand city dataSets
    old_hdr_del = 'delete t?.headers?.["If-None-Match"],delete t?.headers?.["if-none-match"]'
    assert old_hdr_del in src, "[REQ] Missing If-None-Match delete anchor"
    src = src.replace(
        old_hdr_del,
        old_hdr_del + ',delete t?.headers?.["If-Modified-Since"],delete t?.headers?.["if-modified-since"]',
        1,
    )

    old_mac_case = 'case s.pathname.startsWith("/api/v2/weather/"):case s.pathname.startsWith("/api/v3/weather/"):'
    assert old_mac_case in src, "[REQ] Missing /api/v2|v3/weather/ switch anchor"
    tianshu_req_upgrade = (
        'case /^\\/api\\/v[123]\\/availability\\//i.test(s.pathname):'
        'if("CN"===s.searchParams.get("country")?.toUpperCase())s.searchParams.set("country","US");break;'
        'case s.pathname.startsWith("/api/v1/weather/"):case s.pathname.startsWith("/api/v2/weather/"):case s.pathname.startsWith("/api/v3/weather/"):'
        'if("CN"===s.searchParams.get("country")?.toUpperCase())s.searchParams.set("country","US");'
        'if(s.searchParams.has("dataSets")){'
        'const ds=s.searchParams.get("dataSets").split(",").filter(Boolean);'
        'if(ds.includes("currentWeather")&&ds.includes("forecastDaily")){'
        'for(const extra of["airQuality","forecastNextHour","weatherAlerts","weatherChange","trendComparison","news","locationInfo"])'
        'if(!ds.includes(extra))ds.push(extra);'
        's.searchParams.set("dataSets",ds.join(","));'
        '}}'
    )
    src = src.replace(old_mac_case, tianshu_req_upgrade, 1)
    return src

# Note: WAQI's server computes msg.iaqi.pm25.v using 2012 US EPA breakpoints ([0,12.0], [12.1,35.4], [35.5,55.4], [55.5,150.4], [150.5,250.4], [250.5,500.4]),
# whereas NSRingo's WAQI_InstantCast_US table uses 2024 US EPA breakpoints ([0,9.0], ...). Inverting PM2_5 with the 2012 WAQI server table recovers the exact
# physical µg/m³ station concentration so Pollutants2AQI can then calculate authentic 2024 US EPA InstantCast AQI without downward bias!
HYBRID_WAQI_METHOD = """async HybridAirQuality(){
e.info("☑️ Tianshu.HybridAirQuality");
const failed={metadata:{providerName:"WAQI",temporarilyUnavailable:!0},pollutants:[],previousDayComparison:_.Config.CompareCategoryIndexes.UNKNOWN};
const la=Number(this.latitude),lo=Number(this.longitude);
if(!Number.isFinite(la)||!Number.isFinite(lo))return failed;
const ugm3=_.Config.Units.WeatherKit.ugm3,usScale=_.Config.Scales.WAQI_InstantCast_US;
const waqi2012Pm25=[{indexes:[0,50],amounts:[0,12]},{indexes:[51,100],amounts:[12.1,35.4]},{indexes:[101,150],amounts:[35.5,55.4]},{indexes:[151,200],amounts:[55.5,150.4]},{indexes:[201,300],amounts:[150.5,250.4]},{indexes:[301,500],amounts:[250.5,500.4]}];
const invIaqi=(wkType,subIdx)=>{
const ps=usScale?.pollutants?.[wkType];
if(!ps||!Number.isFinite(subIdx)||subIdx<0)return null;
const tbl="PM2_5"===wkType?waqi2012Pm25:ps.ranges.value;
const rng=tbl.find(r=>Number.isFinite(r.indexes[1])&&subIdx<=r.indexes[1])||tbl[5];
if(!rng)return null;
const[iLo,iHi]=rng.indexes,[cLo,cHi]=rng.amounts;
const raw=iHi>iLo?cLo+((subIdx-iLo)/(iHi-iLo))*(cHi-cLo):cLo;
const amt="PARTS_PER_BILLION"===ps.units&&ps.stpConversionFactor>0?raw*ps.stpConversionFactor:raw;
return Math.round(amt*100)/100;
};
const haversineKm=(la1,lo1,la2,lo2)=>{
const R=6371,toR=x=>x*Math.PI/180,dLa=toR(la2-la1),dLo=toR(lo2-lo1);
const h=Math.sin(dLa/2)**2+Math.cos(toR(la1))*Math.cos(toR(la2))*Math.sin(dLo/2)**2;
return 2*R*Math.asin(Math.sqrt(h));
};
const decodeWaqi24hAgo=obsObj=>{
if(!obsObj||"object"!=typeof obsObj)return null;
let maxYest=-1;
for(const k of["pm25","pm10","o3","no2","so2","co"]){
const s=obsObj[k];
if(!s||!Array.isArray(s.v)||0===s.v.length)continue;
const div=Number(s.m)||1;
let cur=Number(s.v[0]),off=0,bestDiff=1e9,valAt24=null;
for(let idx=1;idx<s.v.length;idx++){
const step=s.v[idx];
if(!Array.isArray(step)||step.length<2)continue;
cur+=Number(step[0])||0;
off+=Number(step[1])||0;
const diff=Math.abs(off+86400);
if(diff<=10800&&diff<bestDiff){bestDiff=diff;valAt24=cur/div;}
if(off<-100800)break;
}
if(null!==valAt24&&valAt24>maxYest)maxYest=valAt24;
}
return maxYest>=0?Math.round(maxYest):null;
};
const fetchWaqiStation=async()=>{
const nearRes=await a({url:`https://api.waqi.info/mapq/nearest?n=1&geo=1/${la}/${lo}`,headers:this.headers});
const near=JSON.parse(nearRes?.body??"{}");
const st=near?.d?.[0];
if(!st?.x)return null;
const stLa=Number(st?.geo?.[0]),stLo=Number(st?.geo?.[1]);
if(Number.isFinite(stLa)&&Number.isFinite(stLo)&&haversineKm(la,lo,stLa,stLo)>60)return null;
const sid=Number.parseInt(st.x,10);
const tok=await this.Token(sid);
if(!tok)return null;
const feedRes=await a({url:`https://api.waqi.info/api/feed/@${sid}/aqi.json`,headers:{"Content-Type":"application/x-www-form-urlencoded",Accept:"application/json"},body:`token=${tok}&id=${sid}`});
const feed=JSON.parse(feedRes?.body??"{}");
const msg=feed?.rxs?.obs?.[0]?.msg;
if(!msg?.iaqi)return null;
const map=[["pm25","PM2_5"],["pm10","PM10"],["o3","OZONE"],["no2","NO2"],["so2","SO2"],["co","CO"]];
const polMap=new Map();
for(const[k,wt]of map){
const v=Number(msg.iaqi?.[k]?.v);
if(Number.isFinite(v)){
const amt=invIaqi(wt,v);
if(null!==amt)polMap.set(wt,{amount:amt,pollutantType:wt,units:ugm3});
}
}
const yestIdx=decodeWaqi24hAgo(msg.obs);
return{
stationName:msg?.city?.name||st?.nna||st?.nlo||"WAQI",
attributionUrl:msg?.city?.url||"https://waqi.info/",
reportedTime:Number(msg?.time?.v)||(Date.now()/1e3|0),
geo:msg?.city?.geo||st?.geo||[la,lo],
cca2:st?.cca2,
polMap,
yestUsIdx:yestIdx
};
};
const fetchOpenMeteo=async()=>{
const omUrl=`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${la}&longitude=${lo}&current=us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone&hourly=us_aqi&past_days=1&forecast_days=1`;
const omRes=await a({url:omUrl,headers:{Accept:"application/json"}});
const om=JSON.parse(omRes?.body??"{}");
if(!om?.current)return null;
const c=om.current,polMap=new Map();
const pairs=[["pm2_5","PM2_5"],["pm10","PM10"],["ozone","OZONE"],["nitrogen_dioxide","NO2"],["sulphur_dioxide","SO2"],["carbon_monoxide","CO"]];
for(const[k,wt]of pairs){
const v=Number(c[k]);
if(Number.isFinite(v)&&v>=0)polMap.set(wt,{amount:Math.round(v*100)/100,pollutantType:wt,units:ugm3});
}
let yestUsIdx=null;
if(Array.isArray(om?.hourly?.time)&&Array.isArray(om?.hourly?.us_aqi)&&c.time){
const curIdx=om.hourly.time.indexOf(c.time);
const yIdx=curIdx>=24?curIdx-24:(om.hourly.us_aqi.length>=25?Math.max(0,om.hourly.us_aqi.length-25):-1);
if(yIdx>=0&&Number.isFinite(Number(om.hourly.us_aqi[yIdx])))yestUsIdx=Math.round(Number(om.hourly.us_aqi[yIdx]));
}
return{polMap,yestUsIdx,reportedTime:Date.now()/1e3|0};
};
const[wSettled,mSettled]=await Promise.allSettled([fetchWaqiStation(),fetchOpenMeteo()]);
const wData="fulfilled"===wSettled.status?wSettled.value:null;
const mData="fulfilled"===mSettled.status?mSettled.value:null;
const merged=new Map();
if(mData?.polMap)for(const[k,v]of mData.polMap)merged.set(k,v);
if(wData?.polMap)for(const[k,v]of wData.polMap)merged.set(k,v);
if(0===merged.size)return failed;
const nowSec=Date.now()/1e3|0;
const yestUsIdx=wData?.yestUsIdx??mData?.yestUsIdx??null;
const yestCat=null!==yestUsIdx?_.CategoryIndex(yestUsIdx,usScale.categories):-1;
const pName=wData?`WAQI 实测站 (${wData.stationName})`:"Open-Meteo CAMS";
return e.info("✅ Tianshu.HybridAirQuality",`provider=${pName} pollutants=${merged.size} yestUsAqi=${yestUsIdx}`),{
metadata:{
attributionUrl:wData?.attributionUrl||"https://waqi.info/",
expireTime:nowSec+3600,
language:`${this.language||"zh"}-${this.country||"CN"}`,
latitude:Number(wData?.geo?.[0])||la,
longitude:Number(wData?.geo?.[1])||lo,
providerLogo:m("WAQI",this.version),
providerName:pName,
readTime:nowSec,
reportedTime:wData?.reportedTime||mData?.reportedTime||nowSec,
temporarilyUnavailable:!1,
sourceType:"STATION"
},
pollutants:[...merged.values()],
previousDayComparison:_.Config.CompareCategoryIndexes.UNKNOWN,
_yesterdayUsCategoryIndex:yestCat,
_yesterdayProviderName:`${pName} (US EPA)`
};
}""".replace("\n", "")

def patch_response(src):
    assert "TIANSHU_WEATHERKIT" not in src, "[RESP] Upstream base must be clean unpatched bundle"
    src = MARKER + GEO_HELPER_JS + src
    src = apply_common_defaults(src, "RESP")

    # 0. HTTP/2 :path/:authority URL reconstruction & empty-URL $done({}) protection
    old_ui = 'async function Ui(t,s){const n=new URL(t.url);'
    assert old_ui in src, "[RESP] Missing async function Ui(t,s) anchor"
    new_ui = (
        'async function Ui(t,s){'
        'if(!t?.url){const _p=t?.headers?.[":path"]||t?.headers?.[":Path"]||"",_h=t?.headers?.[":authority"]||t?.headers?.Host||t?.headers?.host||"weatherkit.apple.com";'
        'if(!_p)return{};t.url=`https://${_h}${_p.startsWith("/")?_p:"/"+_p}`;}'
        'const n=new URL(t.url);'
    )
    src = src.replace(old_ui, new_ui, 1)

    # 1. Expand ColorfulClouds AirQuality country allowlist to include TW
    old_cc_aq = 'AirQuality:["CN","HK","MO"]'
    assert old_cc_aq in src, "[RESP] Missing ColorfulClouds AirQuality country list"
    src = src.replace(old_cc_aq, 'AirQuality:["CN","HK","MO","TW"]', 1)

    # 2. Coordinate geofencing in parseWeatherKitURL (Ei)
    old_parse_ret = 'return e.info("✅ parseWeatherKitURL"'
    assert old_parse_ret in src, "[RESP] Missing parseWeatherKitURL return anchor"
    src = src.replace(
        old_parse_ret,
        'i.country=globalThis.__tianshuGeoCountry(i.latitude,i.longitude,i.country);' + old_parse_ret,
        1,
    )

    # 3. Match /api/v1|v2|v3/availability/ and set Cache-Control: no-store
    old_avail_check = 'n.pathname.startsWith("/api/v1/availability/")&&(e.debug(`body: ${JSON.stringify(b)}`),b=function(t,e=[]){return Array.isArray(t)?[...new Set([...t,...e])]:t}(b,c?.Availability?.v2))'
    assert old_avail_check in src, "[RESP] Missing /api/v1/availability/ handler anchor"
    new_avail_check = (
        '/^\\/api\\/v[123]\\/availability\\//i.test(n.pathname)&&(e.debug(`body: ${JSON.stringify(b)}`),'
        'b=function(t,e=[]){return Array.isArray(t)?[...new Set([...t,...e])]:t}(b,c?.Availability?.v2),'
        's.headers&&(delete s.headers.ETag,delete s.headers.etag,delete s.headers["Last-Modified"],delete s.headers["last-modified"],s.headers["Cache-Control"]="no-store"))'
    )
    src = src.replace(old_avail_check, new_avail_check, 1)

    # 4. Refine country from decoded body (e.g. HJ6332012 scale -> CN) in v3 JSON, v2 FlatBuffer, and v3 FlatBuffer
    src = src.replace(
        'const r={...t,version:"v2",weatherKitLanguage:b.weatherAlerts?.metadata?.language}',
        't.country=globalThis.__tianshuGeoCountry(t.latitude,t.longitude,t.country,b);const r={...t,version:"v2",weatherKitLanguage:b.weatherAlerts?.metadata?.language}',
        1,
    )
    src = src.replace(
        'b=Si.decode(i,r);const l={...s,weatherKitLanguage:b.weatherAlerts?.metadata?.language}',
        'b=Si.decode(i,r);s.country=globalThis.__tianshuGeoCountry(s.latitude,s.longitude,s.country,b);const l={...s,weatherKitLanguage:b.weatherAlerts?.metadata?.language}',
        1,
    )
    src = src.replace(
        'b=l;const h=new Set(u.map(t=>t.name)),p={...s,weatherKitLanguage:b.weatherAlerts?.metadata?.language}',
        'b=l;s.country=globalThis.__tianshuGeoCountry(s.latitude,s.longitude,s.country,b);const h=new Set(u.map(t=>t.name)),p={...s,weatherKitLanguage:b.weatherAlerts?.metadata?.language}',
        1,
    )

    # 5. Add HybridAirQuality() onto WAQI class fi
    waqi_anchor = 'class fi{constructor(t,i){'
    assert waqi_anchor in src, "[RESP] Missing WAQI class fi anchor"
    src = src.replace(waqi_anchor, 'class fi{' + HYBRID_WAQI_METHOD + 'constructor(t,i){', 1)

    # 6. Wire Bi() InjectPollutants to auto-fallback to i.waqi.HybridAirQuality() whenever ColorfulClouds/QWeather returns empty/unavailable pollutants
    old_inj_pol = (
        'const a=!Array.isArray(t?.pollutants)||0===t.pollutants.length,o=a?await async function(t,i){'
        'if("QWeather"===(e.info("☑️ InjectPollutants"),t?.AirQuality?.Current?.Pollutants?.Provider))'
        '{const t=await i.qWeather.CurrentAirQuality();return e.info("✅ InjectPollutants"),t}'
        '{const t=await i.colorfulClouds.CurrentAirQuality();return e.info("✅ InjectPollutants"),t}}(i,n):t'
    )
    assert old_inj_pol in src, "[RESP] Missing Bi() InjectPollutants anchor"
    new_inj_pol = (
        'const a=!Array.isArray(t?.pollutants)||0===t.pollutants.length,o=a?await async function(t,i){'
        'e.info("☑️ InjectPollutants");'
        'let res="QWeather"===t?.AirQuality?.Current?.Pollutants?.Provider?await i.qWeather.CurrentAirQuality():await i.colorfulClouds.CurrentAirQuality();'
        'if(!res?.metadata||res.metadata.temporarilyUnavailable||!Array.isArray(res.pollutants)||0===res.pollutants.length){'
        'e.warn("InjectPollutants","Primary pollutant API unavailable/empty; cascading to WAQI Ground Station + Open-Meteo CAMS");'
        'res=await i.waqi.HybridAirQuality();'
        '}'
        'return e.info("✅ InjectPollutants"),res}(i,n):t,_hyPol=o'
    )
    src = src.replace(old_inj_pol, new_inj_pol, 1)

    # 7. Fix c=t=>... US EPA check in InjectComparison so Calculate + WAQI_InstantCast_US passes t?.categoryIndex,
    #    and wire Bi() InjectComparison to use HybridAirQuality's exact 24h-ago US EPA categoryIndex!
    old_is_epa = 'c=t=>{switch(e.info("☑️ isHJ6332012",`currentIndexProvider: ${t}`),t){case"WAQI":case"ColorfulCloudsUS":return e.info("✅ isHJ6332012",!0),!0;default:return e.info("✅ isHJ6332012",!1),!1}}'
    assert old_is_epa in src, "[RESP] Missing InjectComparison isEPA (c=t=>...) anchor"
    new_is_epa = 'c=t=>{switch(e.info("☑️ isEPA",`currentIndexProvider: ${t}`),t){case"Calculate":return"WAQI_InstantCast_US"===s?.AirQuality?.Calculate?.Algorithm;case"WAQI":case"ColorfulCloudsUS":return e.info("✅ isEPA",!0),!0;default:return e.info("✅ isEPA",!1),!1}}'
    src = src.replace(old_is_epa, new_is_epa, 1)

    old_inj_cmp = 'p=u?await async function(t,i,s,n,a){e.info("☑️ InjectComparison");'
    assert old_inj_cmp in src, "[RESP] Missing Bi() InjectComparison anchor"
    new_inj_cmp = (
        'p=u?await async function(t,i,s,n,a){e.info("☑️ InjectComparison");'
        'if(_hyPol?._yesterdayUsCategoryIndex>0&&t?.categoryIndex>0){'
        'return e.info("✅ InjectComparison","Using WAQI/CAMS 24h US EPA comparison"),{'
        'metadata:{providerName:_hyPol._yesterdayProviderName||"WAQI (US EPA)",temporarilyUnavailable:!1},'
        'previousDayComparison:_.CompareCategoryIndexes(t.categoryIndex,_hyPol._yesterdayUsCategoryIndex)'
        '};}'
    )
    src = src.replace(old_inj_cmp, new_inj_cmp, 1)

    old_cmp_err = 'return e.error("colorfulCloudsComparison",`无法从彩云天气获取${s.metadata.temporarilyUnavailable?"昨日":"今日"}的空气质量数据`),{...s,metadata:n(!0),previousDayComparison:o}'
    assert old_cmp_err in src, "[RESP] Missing colorfulCloudsComparison fallback anchor"
    new_cmp_err = (
        '{const hy=await a.waqi.HybridAirQuality(),_curCat=i||t?.categoryIndex;'
        'if(hy?._yesterdayUsCategoryIndex>0&&_curCat>0)return{metadata:{providerName:hy._yesterdayProviderName||"WAQI (US EPA)",temporarilyUnavailable:!1},previousDayComparison:_.CompareCategoryIndexes(_curCat,hy._yesterdayUsCategoryIndex)};}'
        + old_cmp_err
    )
    src = src.replace(old_cmp_err, new_cmp_err, 1)
    return src

def main():
    assert os.path.exists(UPSTREAM_REQ_PATH) and os.path.exists(UPSTREAM_RESP_PATH), (
        "Missing clean upstream base bundles in scripts/weatherkit/upstream/!"
    )
    req_src = open(UPSTREAM_REQ_PATH).read()
    resp_src = open(UPSTREAM_RESP_PATH).read()
    new_req = patch_request(req_src)
    new_resp = patch_response(resp_src)
    open(REQ_PATH, "w").write(new_req)
    open(RESP_PATH, "w").write(new_resp)
    for p in (REQ_PATH, RESP_PATH):
        chk = subprocess.run(["node", "--check", p], text=True, capture_output=True)
        assert chk.returncode == 0, f"Syntax error in {p}: {chk.stderr}"
    print(f"SUCCESS: Patched request.bundle.js ({len(new_req)}B) & response.bundle.js ({len(new_resp)}B) with TIANSHU_WEATHERKIT_V4_1_1!")

if __name__ == "__main__":
    main()
