from pathlib import Path
from lxml import html
import re
p=Path(__file__).parent
s=(p/'index.html').read_text()
d=html.fromstring(s)
assert len(d.xpath('//section[contains(@class,"stage")]'))==11
assert [i.get('id') for i in d.xpath('//section[contains(@class,"stage")]')]==[f'krok-{j}' for j in range(11)]
assert len(d.xpath('//a[@data-chapter]'))==len(d.xpath('//article[@data-doc]'))==6
assert len(d.xpath('//div[contains(@class,"cycle-ok")]'))==4
assert len(d.xpath('//div[contains(@class,"flow")]'))==5
assert not d.xpath('//a[@class="release"]|//div[@class="cycle-ok"]//a')
assert d.xpath('//*[@id="krok-10"]//div[contains(@class,"cycle-node")]/text()')==['Aktuální funkční aplikace','Revize','Testování']
assert not d.xpath('//*[@id="krok-10"]//*[@class="cycle-ok"]')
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
print('OK: 11 kroků, 6 úplných částí, 5 iterací, unikátní identifikátory.')
