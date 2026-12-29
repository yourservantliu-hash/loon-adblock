(function(){
if(typeof $response==="undefined"){
try{
var hdrs=($request&&$request.headers)||{};
var rpid="";
for(var hk in hdrs){if(Object.prototype.hasOwnProperty.call(hdrs,hk)&&hk.toLowerCase()==="rpid"){rpid=String(hdrs[hk]||"");break}}
if(rpid.indexOf("1000002")>=0||rpid.indexOf("1000019")>=0){
$done({response:{status:404,headers:{"Content-Type":"text/plain","Content-Length":"0"},body:""}});
return;
}
}catch(e){}
$done({});
return;
}
var result={},budget=30000;
function fields(b){
var p=0,items=[];
function v(){var x=0,m=1;for(var i=0;i<10&&p<b.length;i++){var c=b[p++];x+=(c&127)*m;if(c<128)return x;m*=128}throw 1}
while(p<b.length){
if(--budget<0)throw 2;
var start=p,t=v(),k=Math.floor(t/8),w=t%8,h=p,a=0;
if(k<1||k>536870911)throw 3;
if(w===0)v();else if(w===1)p+=8;else if(w===5)p+=4;else if(w===2){var n=v();a=p;p+=n}else throw 4;
if(p>b.length)throw 5;
items.push({k:k,tag:b.subarray(start,h),raw:b.subarray(start,p),body:a?b.subarray(a,p):null});
}return items}
function join(arr){var n=0,i;for(i=0;i<arr.length;i++)n+=arr[i].length;
var b=new Uint8Array(n),p=0;for(i=0;i<arr.length;i++){b.set(arr[i],p);p+=arr[i].length}return b}
function size(n){var a=[];while(n>127){a.push((n&127)|128);n>>>=7}a.push(n);return new Uint8Array(a)}
function str(b){var s='';for(var i=0;i<b.length;i+=1024)s+=String.fromCharCode.apply(null,b.subarray(i,i+1024));return s.replace(/\\\//g,'/')}
function book(s){return /\xe4\xba\x91\xe4\xb8\x8a\xe4\xb9\xa6\xe5\x9f\x8e|\\u4e91\\u4e0a\\u4e66\\u57ce|%E4%BA%91%E4%B8%8A%E4%B9%A6%E5%9F%8E/i.test(s)}
function visit(b,d){
var list=fields(b),parts=[],num=0,drop=0,changed=false;
var icons=d===4&&str(b).indexOf('/fs/advert/icon/')>=0;
for(var i=0;i<list.length;i++){
var f=list[i];
if(f.k===[7,1,2,5,8][d]&&f.body){
num++;
if(d===4){
var s=str(f.body),isBook=book(s);
if(!icons&&!isBook&&fields(f.body).some(function(x){return x.k===7&&x.body&&/\/fs\/advert\/polite\/\d/.test(str(x.body))})){drop++;changed=true;continue}
}else{
var next=visit(f.body,d+1);
if(next===null){drop++;changed=true;continue}
if(next!==f.body){parts.push(f.tag,size(next.length),next);changed=true;continue}
}}
parts.push(f.raw)}
if(num&&drop===num){if(d===4)return null;throw 6}
return changed?join(parts):b}
try{var b=$response.body;if(b instanceof Uint8Array&&b.length<400000){var z=visit(b,0);if(z&&z.length<b.length){result.body=z}}}catch(e){result={}}
$done(result);
})();
