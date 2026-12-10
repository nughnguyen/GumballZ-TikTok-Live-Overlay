/* VietQR account-transfer parser. No network requests; never follows QR URLs. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GumballZVietQR=api;})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const fail=()=>{throw new Error('Mã QR không phải VietQR chuyển khoản tài khoản hợp lệ. Hãy chọn QR nhận tiền từ app ngân hàng.');};
  function crc(bytes){let result=0xffff;for(const byte of bytes){result^=byte<<8;for(let i=0;i<8;i++)result=(result&0x8000)?((result<<1)^0x1021)&0xffff:(result<<1)&0xffff;}return result.toString(16).toUpperCase().padStart(4,'0');}
  function fields(bytes){const out={};let offset=0;while(offset<bytes.length){if(offset+4>bytes.length)fail();const tag=String.fromCharCode(...bytes.slice(offset,offset+2)),lengthText=String.fromCharCode(...bytes.slice(offset+2,offset+4));if(!/^\d{2}$/.test(tag)||!/^\d{2}$/.test(lengthText)||Object.hasOwn(out,tag))fail();const length=Number(lengthText);offset+=4;if(offset+length>bytes.length)fail();out[tag]=bytes.slice(offset,offset+length);offset+=length;}return out;}
  const decode=value=>new TextDecoder('utf-8',{fatal:true}).decode(value||new Uint8Array());
  function parse(value){
    if(typeof value!=='string'||value.length>2048)fail();const bytes=new TextEncoder().encode(value.trim());
    if(!/6304[0-9A-Fa-f]{4}$/.test(decode(bytes.slice(-8))))fail();
    const data=fields(bytes);if(decode(data['63']).toUpperCase()!==crc(bytes.slice(0,-4))||decode(data['00'])!=='01'||decode(data['53'])!=='704'||decode(data['58'])!=='VN')fail();
    const merchant=fields(data['38']||new Uint8Array());if(decode(merchant['00'])!=='A000000727'||decode(merchant['02'])!=='QRIBFTTA')fail();
    const receiver=fields(merchant['01']||new Uint8Array());const bankCode=decode(receiver['00']),accountNumber=decode(receiver['01']),accountName=decode(data['59']).trim();
    if(!/^\d{6}$/.test(bankCode)||!/^\d{4,32}$/.test(accountNumber)||accountName.length>100||/[\u0000-\u001f]/.test(accountName))fail();
    return{bankCode,accountNumber,accountName};
  }
  return{parse,crc};
});
