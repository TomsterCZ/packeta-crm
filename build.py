import re, html
from pathlib import Path
base=Path(__file__).parent
md=(base/'spec.md').read_text()
chapters=re.split(r'^# [IVX]+\. ', md,flags=re.M)[1:]
assert len(chapters)==5
names=['Smysl a cíl','Lidé a role','Základní procesy','Objekty a vztahy','Hlavní funkcionality']
summaries=['Formulace hlavního účelu aplikace a cílů zadání v obecné rovině.', 'Definice typů uživatelů, jejich odpovědnosti a vzájemné vztahy.', 'Mapování základních činností, které se aplikace snaží popisovat.', 'Evidované objekty, jejich vlastnosti a vzájemné vazby.', 'Co má aplikace umožňovat uživatelům.']
def fmt(s):
    s=html.escape(s)
    s=re.sub(r'\*\*(.+?)\*\*',r'<strong>\1</strong>',s)
    return re.sub(r'(?<!\*)\*([^*]+)\*(?!\*)',r'<em>\1</em>',s)
def render(s):
    r=[]
    listopen=False
    for b in s.strip().split('\n\n'):
        if b.startswith('- '):
            if not listopen:r.append('<ul>');listopen=True
            r.append('<li>'+fmt(b[2:])+'</li>')
            continue
        if listopen:r.append('</ul>');listopen=False
        if b.startswith('## '):r.append('<h3>'+fmt(b[3:])+'</h3>')
        else:r.append('<p>'+fmt(b)+'</p>')
    if listopen:r.append('</ul>')
    return '\n'.join(r)
bodies=[render(c.split('\n',1)[1]) for c in chapters]
excerpts=[]
for c in chapters:
    ps=c.split('\n\n')
    text=next((p for p in ps[1:] if not p.startswith(('#','*','-'))), '')
    excerpts.append(text[:200].rsplit(' ',1)[0]+'…' if len(text)>200 else text)
roman=['I','II','III','IV','V']
links=''.join(f'<li><a class="chapter-link" href="#kapitola-{i}" data-chapter="{i}"><span class="chapter-number">{roman[i-1]}.</span><span><strong>{n}</strong><small>{s}</small></span><span class="chapter-arrow" aria-hidden="true">↗</span><span class="hover-preview" aria-hidden="true"><strong>{n}</strong><span>{html.escape(excerpts[i-1])}</span><small>Otevřít část {roman[i-1]} ↗</small></span></a></li>' for i,(n,s) in enumerate(zip(names,summaries),1))
docs=''.join(f'<article class="doc-chapter" id="kapitola-{i}" data-doc="{i}" hidden><p class="doc-eyebrow">Výchozí produktová specifikace / Část {roman[i-1]}</p><h1 tabindex="-1">{n}</h1>{b}</article>' for i,(n,b) in enumerate(zip(names,bodies),1))
tabs=''.join(f'<button type="button" data-open="{i}"><span>{roman[i-1]}.</span> {n}</button>' for i,n in enumerate(names,1))
def stage(n,title,body,cls=''):
    return f'<section class="stage {cls}" id="krok-{n}"><div class="step-marker"><span>{n}</span></div><div class="step-body"><h2>{title}</h2>{body}</div></section>'
def cycle(i,entry,version,question):
    return f'''<div class="flow" aria-label="Iterační cyklus kroku {i}">
<div class="cycle-node assignment">{entry}</div><div class="flow-down" aria-hidden="true"></div>
<div class="cycle-node version">{version}</div><div class="flow-down" aria-hidden="true"></div>
<div class="cycle-node review">Revize a testování</div>
<div class="feedback"><span>Návrhy změn</span><span aria-hidden="true">↑</span></div>
<div class="flow-down" aria-hidden="true"></div><div class="cycle-ok"><span>OK</span><small>{question}</small></div><div class="flow-down to-next" aria-hidden="true"></div></div>'''
a=[
stage(0,'Zběžné seznámení se zadáním','<p>Velmi letmé, bez podrobného studia detailních otázek či snahy o jejich rozbor, zapamatování.</p>'),
stage(1,'Výchozí představa','<p class="without-ai">Vlastní "old-school" práce bez vstupu AI a bez externích vstupů.</p><ol class="chapters">'+links+'</ol>'),
stage(2,'AI produktová specifikace','<p>Zadání výchozí produktové specifikace ChatGPT a Claudovi pro vytvoření dvou konkurenčních návrhů řešení.</p><p class="accent">Doplnění chybějících částí, nové návrhy a alternativní způsoby řešení.</p>'),
stage(3,'Syntéza návrhů řešení','<p>Porovnání výchozí představy s oběma návrhy AI. Výběr vhodných doplnění, alternativ a úprav. Sjednocení vybraných částí do jednoho návrhu.</p>'),
stage(4,'Hotová produktová specifikace','<p>Soubor cílů, rolí, procesů, objektů, vztahů a funkcionalit po syntéze s vybranými návrhy AI.</p>'),
]
for n,title,body,entry,ver,q in [
(5,'Vývoj první verze aplikace','<p>Rozdělení práce mezi člověka a AI. Určení odpovědnosti za návrh, vývoj a nezávislou revizi aplikace.</p>','Zadání vývoje','První funkční verze',''),
(6,'Detailní vyhodnocení původního zadání','<p>Porovnání jednotlivých požadavků s aplikací. Vyhodnocení úplného, částečného nebo chybějícího pokrytí zadání. Návrhy změn funkcionalit a designu.</p>','Zadání změn','Upravená aplikace','Soulad se zadáním'),
(7,'Doplnění datového modelu a dat','<p class="accent"><u>Průzkum a vyhledání skutečných dat</u></p><p>Uživatelé, role, zákazníci, firmy, kontakty, podrobné údaje, vazby a historie práce. Oddělení skutečných údajů od fiktivních vztahů a historie.</p>','Zadání změn','Aplikace s daty','Ověřené vazby a data'),
(8,'Srovnání s konkurenčními produkty','<p>Výběr deseti nejúspěšnějších konkurenčních komerčních produktů. Analýza jejich funkcionalit, struktury a způsobu práce. Porovnání a vytvoření seznamu položek k doplnění.</p>','Zadání změn','Rozšířená aplikace','Ověřené doplnění')]:
    a.append(stage(n,title,body+cycle(n,entry,ver,q),'iterative'))
a.append(stage(9,'První ucelená verze aplikace','<p>v1.0</p>','finish'))
template=(base/'template.html').read_text()
htmlout=template.replace('<!--STAGES-->','\n'.join(a)).replace('<!--DOCS-->',docs).replace('<!--TABS-->',tabs)
(base/'index.html').write_text(htmlout)
