import re, html
from pathlib import Path
base=Path(__file__).parent
md=(base/'spec.md').read_text()
chapters=re.split(r'^# [IVX]+\. ', md,flags=re.M)[1:]
assert len(chapters)==6
names=[c.splitlines()[0] for c in chapters]
summaries=['Formulace hlavního účelu aplikace a cílů zadání v obecné rovině.', 'Mapování základních činností, které se aplikace snaží popisovat.', 'Evidované objekty, jejich vlastnosti a vzájemné vazby.', 'Co má aplikace umožňovat uživatelům.', 'Definice typů uživatelů, jejich odpovědnosti a vzájemné vztahy.', 'Možná rozšíření a otevřené otázky pro další práci.']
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
bodies=[render(c.split('\n',1)[1]).replace('>\n<','><') for c in chapters]
roman=['I','II','III','IV','V','VI']
links=''.join(f'<li><a class="chapter-link" href="#cast-{i}" data-chapter="{i}"><span class="chapter-number">{roman[i-1]}.</span><span><strong>{n}</strong><small>{s}</small></span><span class="hover-preview" aria-hidden="true"><strong>{n}</strong><span class="preview-copy"></span><small>Otevřít část {roman[i-1]} ↗</small></span></a></li>' for i,(n,s) in enumerate(zip(names,summaries),1))
docs=''.join(f'<article class="doc-chapter" id="cast-{i}" data-doc="{i}" hidden><p class="doc-eyebrow">Výchozí produktová specifikace / Část {roman[i-1]}</p><h1 tabindex="-1">{n}</h1><div class="prose">{b}</div></article>' for i,(n,b) in enumerate(zip(names,bodies),1))
tabs=''.join(f'<button type="button" data-open="{i}"><span>{roman[i-1]}.</span> {n}</button>' for i,n in enumerate(names,1))
def stage(n,title,body,cls=''):
    return f'<section class="stage {cls}" id="krok-{n}"><div class="step-marker"><span>{n}</span></div><div class="step-body"><h2>{title}</h2>{body}</div></section>'
def cycle(i,version,question):
    prompt={5:"Funguje to v praxi?",7:"Co ještě chybí?",8:"Co doplnit?",9:"Co se osvědčilo?",10:"Co převzít?",12:"Co dále zlepšit?"}[i]
    quadrants=''.join(f'<g transform="rotate({angle} 143 65)"><circle cx="143" cy="22" r="2.9" fill="currentColor" stroke="none"/><path d="M151 22.75 A43 43 0 0 1 185.25 57 M180.6 51.6 L185.25 57 L187.8 50.5"/></g>' for angle in (0,90,180,270))
    extra=' ongoing' if i==12 else ''
    branch='' if i==12 else '<path d="M190 69 C204 86 227 86 262 86 Q282 86 282 106 V130" stroke="var(--green)"/>'
    ok='' if i==12 else f'<div class="cycle-ok"><svg class="exit" viewBox="0 0 8 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M4 0V39 M1.25 34.5 4 39 6.75 34.5"/></svg><span>OK</span><small>{question}</small></div>'
    return f'''<div class="flow{extra}" role="group" aria-label="Iterační cyklus kroku {i}">
<svg viewBox="0 0 320 130" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">{quadrants}
{branch}</svg>
<div class="cycle-node version">{version}</div>
<div class="cycle-node review">Revize</div><div class="cycle-node testing">Testování</div>
<div class="feedback"><span>Návrhy změn</span></div><div class="prompt">{prompt}</div>
{ok}</div>'''

def download(file, label):
    return f'''<a class="pdf-link" href="{file}" download><svg aria-hidden="true" width="18" height="20" viewBox="0 0 20 22" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path d="M12 1.5H4a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5zM12 1.5v6h6M10 10v7m-3-3 3 3 3-3"/></svg>{label} <span>PDF</span></a>'''
a=[
stage(0,'Zběžné seznámení se zadáním','<p>Velmi letmé, bez podrobného studia detailních otázek či snahy o jejich rozbor, zapamatování.</p>'),
stage(1,'Výchozí představa – vlastní produktová specifikace','<p class="without-ai">"Old-school" práce bez vstupu AI a bez externích vstupů.</p><ol class="chapters">'+links+'</ol>'+download('vychozi-produktova-specifikace.pdf','Výchozí produktová specifikace')),
stage(2,'AI produktová specifikace','<p>Zadání požadavku na vytvoření produktové specifikace pro B2B CRM dvěma různým AI.</p><div>'+download('AI produktová specifikace 1.pdf','AI produktová specifikace 1')+'</div><div>'+download('AI produktová specifikace 2.pdf','AI produktová specifikace 2')+'</div>'),
stage(3,'Syntéza návrhů produktové specifikace','<p>Porovnání výchozí představy s oběma návrhy AI. Výběr vhodných doplnění, alternativ a úprav. Sjednocení vybraných částí do jednoho návrhu.</p><details><summary>Podněty AI k posouzení v krocích 3 a 4</summary><ul><li>Obchodní příležitosti a nabídky. Kdy evidovat fázi obchodu, hodnotu a důvod ztráty?</li><li>Integrace. Odkud přebírat počty zásilek a jak propojit komunikaci s podporou?</li><li>Měsíční objemy. Jak včas poznat, že zákazník posílá méně zásilek?</li><li>Upozornění. Má obchodník dostat zprávu i při poklesu objemu nebo před koncem smlouvy?</li><li>Práce v terénu. Co potřebuje obchodník vyřídit z telefonu?</li><li>Cíle a ukazatele. Podle čeho vedení vyhodnotí výsledky týmu?</li><li>IČO. Jak postupovat při nalezení dvou karet stejné firmy?</li><li>Soukromí. Jaká pravidla mají platit pro záznamy schůzek, kontaktní údaje a automatické kontroly košíků?</li></ul></details>'),
stage(4,'Revize produktové specifikace','<p>Kontrola úplnosti návrhu a návaznosti mezi cíli, procesy, objekty, funkcemi a rolemi. Dvě různé oponentury AI. Vyhodnocení podnětů z kroku 3 a zapracování vybraných připomínek.</p><span class="artifact">Ucelená verze produktové specifikace</span>'),
]
milestones={
 7:'<span class="release"><span class="label">První ucelená verze aplikace</span> <b>v1.0</b></span>',
 8:'<span class="release"><span class="label">Aplikace s daty</span> <b>v2.0</b></span>',
 10:'<span class="release"><span class="label">Rozšířená aplikace</span> <b>v3.0</b></span>'
}
for n,title,body,ver,q in [
(5,'Vývoj první verze aplikace','<p>AI vývoj a testování, zda vše funguje a odpovídá produktové specifikaci.</p>','První funkční verze',''),
(6,'Doplnění testovacích dat','<p>Firmy, obchodníci, kontakty, jednání, úkoly.</p><p>Základní zadání pro další vývoj a testování.</p>',None,None),
(7,'Konfrontace s původním zadáním','<p>Nyní konečně – vyhodnocení, zda aplikace plně řeší všechny body zadání. Náprava částečného nebo chybějícího pokrytí zadání.</p>','Upravená aplikace','Soulad se zadáním'),
(8,'Doplnění datového modelu a dat','<p>Naplnění aplikace co možná nejvíce reálnými daty</p><p>Uživatelé, role, zákazníci, kontakty, detaily zákazníků, aktivity</p>','Aplikace s daty','Ověřené vazby a data'),
(9,'Porovnání s referenčními B2B CRM systémy','<p>Průzkum dostupných interních CRM.</p><p>Jsou v nich nějaké zajímavé funkcionality, které by mohly být inspirativní?</p>','Upravená aplikace','Ověřené změny'),
(10,'Srovnání s konkurenčními produkty','<p>Výběr deseti nejúspěšnějších konkurenčních komerčních produktů. Analýza jejich funkcionalit, struktury a způsobu práce. Porovnání a vytvoření seznamu položek k doplnění.</p>','Rozšířená aplikace','Ověřené doplnění')]:
    if ver is None:
        a.append(stage(n,title,body))
        continue
    a.append(stage(n,title,body+milestones.get(n,'')+cycle(n,ver,q),'iterative'))
a.append(stage(11,'“Finální” verze aplikace','','finish'))
a.append(stage(12,'Průběžné vylepšování a konstrukce výhledového backlogu','<p>Podněty z každodenní práce s aplikací, výběr změn a opakované ověřování jejich přínosu v praxi.</p>'+cycle(12,'Aktuální funkční aplikace',''),'iterative'))
template=(base/'template.html').read_text()
htmlout=template.replace('<!--STAGES-->','\n'.join(a)).replace('<!--DOCS-->',docs).replace('<!--TABS-->',tabs)
(base/'index.html').write_text(htmlout)
