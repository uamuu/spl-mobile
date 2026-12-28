'use strict'
const Columns=(()=>{
  function choose(title,fields){
    return new Promise((resolve,reject)=>{
      const dialog=document.createElement('dialog')
      dialog.className='mapping'
      const form=document.createElement('form')
      form.method='dialog'
      const heading=document.createElement('h2')
      heading.textContent=title
      form.append(heading)
      const selectors=fields.map(({name,values,index})=>{
        const label=document.createElement('label')
        label.textContent=name
        const select=document.createElement('select')
        select.required=true
        select.add(new Option('เลือก…',''))
        values.forEach((v,i)=>select.add(new Option(v,String(i))))
        select.value=index<0?'':String(index)
        label.append(select)
        form.append(label)
        return select
      })
      for(const text of ['ตกลง','ยกเลิก']){
        const button=document.createElement('button')
        button.textContent=text
        button.className='primary-button'
        if(text==='ยกเลิก'){
          button.type='button'
          button.onclick=()=>dialog.close()
        }
        form.append(button)
      }
      form.onsubmit=e=>{
        e.preventDefault()
        const result=selectors.map(s=>Number(s.value))
        if(new Set(result).size!==result.length){
          heading.textContent='โปรดเลือกคอลัมน์ไม่ซ้ำกัน'
          return
        }
        resolve(result)
        dialog.close('ok')
      }
      dialog.onclose=()=>{
        dialog.remove()
        if(dialog.returnValue!=='ok')reject(Error('ยกเลิกการนำเข้าแล้ว'))
      }
      dialog.append(form)
      document.body.append(dialog)
      dialog.showModal()
    })
  }
  async function map(grid,headers,manual){
    const normalize=v=>String(v??'').trim().toLowerCase().replace(/[ _-]/g,'')
    const keys=[['customerid','id','รหัสลูกค้า'],['type','customertype','tier','ระดับสมาชิก'],['date','datetime','purchasedate','วันที่ซื้อ'],['product','item','สินค้า'],['amount','price','ยอดขาย'],['branch','store','ชื่อสาขา']]
    const match=row=>headers.map((h,i)=>row.findIndex(v=>[normalize(h),...keys[i]].includes(normalize(v))))
    let start=-1,best=-1
    grid.slice(0,30).forEach((row,i)=>{
      const score=match(row).filter(j=>j>=0).length
      if(score>best){best=score;start=i}
    })
    if(start<0||grid[start].length<6)throw Error('ต้องมีอย่างน้อย 6 คอลัมน์')
    const first=grid[start]
    let pos=match(first)
    if(manual||pos.includes(-1)||new Set(first.map(normalize)).size!==first.length){
      const values=Array.from(first,(v,i)=>(i+1)+' · '+String(v??'').slice(0,80))
      pos=await choose('จับคู่คอลัมน์',headers.map((name,i)=>({name,values,index:pos[i]})))
    }
    const result=[headers]
    result.lineNumbers=[]
    grid.slice(start+1).forEach((row,i)=>{
      if(!row.some(v=>String(v??'').trim()))return
      result.push(pos.map(j=>row[j]))
      result.lineNumbers.push(start+i+2)
    })
    return result
  }
  return {map,choose}
})()
