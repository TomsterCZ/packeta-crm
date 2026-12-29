from pathlib import Path
from lxml import html
import re
p=Path(__file__).parent
s=(p/'index.html').read_text()
d=html.fromstring(s)
assert len(d.xpath('//section[contains(@class,"stage")]'))==12
assert [i.get('id') for i in d.xpath('//section[contains(@class,"stage")]')]==[f'krok-{j}' for j in range(12)]
assert len(d.xpath('//a[@data-chapter]'))==len(d.xpath('//article[@data-doc]'))==6
assert len(d.xpath('//div[contains(@class,"cycle-ok")]'))==5
assert len(d.xpath('//div[contains(@class,"flow")]'))==6
assert not d.xpath('//a[@class="release"]|//div[@class="cycle-ok"]//a')
assert d.xpath('//*[@id="krok-11"]//div[contains(@class,"cycle-node")]/text()')==['Aktuální funkční aplikace','Revize','Testování']
assert not d.xpath('//*[@id="krok-11"]//*[@class="cycle-ok"]')
docs=d.xpath('//article[@data-doc]')
assert 'Přenositelnost informací' in re.findall(r'Přenositelnost informací', docs[0].text_content())[0]
assert 'Smlouvy o dočasných akcích' in docs[3].text_content()
assert 'výchozí' in s.lower()
assert len(set(d.xpath('//@id')))==len(d.xpath('//@id'))
# Varování, pokud chybí některý nepřerušený odstavec z původních kapitol.
md=(p/'spec.md').read_text()
for paragraph in md.split('\n\n'):
    if not paragraph.startswith('#'):
        plain=re.sub(r'\*','',paragraph.removeprefix('- ')).strip()
        assert not plain or plain in d.text_content(),plain[:100]
(p/'runtime.js').write_text(d.xpath('//script')[0].text_content())
print('OK: 12 kroků, 6 úplných částí, 6 iterací, unikátní identifikátory.')
assert 'nice2meet.you' in d.findtext('.//title') and 'contenteditable' not in s and 'Upravit texty' not in s
assert d.get_element_by_id('krok-5').xpath('.//*[@class="step-body"]/*/text()') == ['Doplnění testovacích dat','Firmy, obchodníci, kontakty, jednání, úkoly.','Základní zadání pro další vývoj a testování.']
assert not d.get_element_by_id('krok-5').xpath('.//svg')
assert 'referenčními B2B CRM' in d.get_element_by_id('krok-8').text_content()
assert 'Podněty AI k posouzení' not in s and 'Revize produktové specifikace' not in s
assert d.xpath('//*[@id="krok-3"]//*[@class="artifact"]/text()') == ['Ucelená verze produktové specifikace']
assert d.xpath('//*[@id="krok-4"]//h2/text()') == ['Vývoj první verze aplikace']
