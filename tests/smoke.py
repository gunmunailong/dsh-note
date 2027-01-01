"""Local DOM and selection-slot fixture. Run with Python Playwright + Chromium."""
import os, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

script = Path(__file__).resolve().parents[1].joinpath("client.js").read_text()
fixture = """
<meta charset=utf-8><title>测试</title>
<div data-chat-flow-key="a"><p data-text-interaction-source>第一处文本 <b>SF ≠ OF</b> 有符号比较</p></div>
<div data-chat-flow-key="b"><p data-text-interaction-source>第二处文本 SF ≠ OF 有符号比较</p></div>
<script>
let slots={},cleanup=[]
window.__ModuleLoader__={load(m){
 const react={useEffect:f=>cleanup.push(f()),createElement(tag,props,...children){
 const el=document.createElement(tag);el.append(...children);el.onclick=props?.onClick
 el.onpointerdown=props?.onPointerDown;return el}}
 m.factory(()=>react).apply({effect:f=>cleanup.push(f()),slots:{
 inject:(_,f)=>f(),register:({name},c)=>slots[name.split('.').pop()]=c
 },get:()=>({openSession:id=>activate(id)})})
}}
function activate(sessionId){
 document.querySelector('#header')?.remove()
 const b=slots.utilities({sessionId});b.id='header';document.body.append(b)
}
function selectText(){
 const r=new Range();r.selectNodeContents(document.querySelector('b'))
 getSelection().removeAllRanges();getSelection().addRange(r)
 document.body.append(slots['selection-actions']({sessionId:'one',readText:()=>getSelection().toString(),
 clearSelection:()=>getSelection().removeAllRanges(),dismiss(){}}))
}
</script>"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
    page = browser.new_page()
    page.set_default_timeout(3000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("http://fixture.test/", lambda r: r.fulfill(content_type="text/html",body=fixture))
    def boot():
        page.goto("http://fixture.test/")
        page.add_script_tag(content=script)
        page.evaluate("activate('one')")
    boot()
    page.evaluate("selectText()")
    page.locator("span button").first.click()
    page.locator("textarea").fill("对照笔记 <img src=x>")
    page.get_by_text("保存", exact=True).click()
    boot()
    assert page.evaluate("""[...CSS.highlights.get('dshnote0fill')].map(r=>r.startContainer.parentElement.tagName)""")==["B"]
    page.locator("b").click()
    assert page.locator("textarea").input_value().startswith("对照")
    page.get_by_text("取消", exact=True).click()
    page.evaluate("activate('two')")
    assert page.evaluate("CSS.highlights.get('dshnote0fill').size")==0
    page.locator("#header").click()
    page.get_by_text("全部",exact=True).click()
    page.get_by_text("回到原文").click()
    assert page.evaluate("CSS.highlights.get('dshnote0fill').size")==1
    page.locator("b").click()
    page.on("dialog",lambda d:d.accept())
    page.get_by_text("删除",exact=True).click()
    boot()
    assert page.evaluate("localStorage['dsh-note:v1']")=="[]"
    assert page.evaluate("CSS.highlights.get('dshnote0fill').size")==0
    assert not errors,errors
    browser.close()
    print("PASS: selection, persistence, repeated text, session switch, jump, deletion")
