# Aplikace pro iPhone

První verze: úkoly, interakce a firmy obchodníka, nový úkol a nová interakce hlasem. Používá stejný server jako web, data jsou společná.

## Jak ji dostat do iPhonu

1. Na Macu z App Store nainstalujte **Xcode** a při prvním spuštění zvolte i podporu **iOS**.
2. Otevřete `ios/CRM.xcodeproj`. V Xcode → Settings → Accounts přidejte své Apple ID.
3. Vlevo klepněte na projekt CRM → Signing & Capabilities → Team: vaše jméno (Personal Team).
4. Připojte iPhone kabelem, na telefonu potvrďte Důvěřovat a nahoře v Xcode ho vyberte jako cíl.
5. Na iPhonu zapněte Nastavení → Soukromí a zabezpečení → **Režim pro vývojáře** a restartujte ho. Volba se ukáže až po připojení k Xcode.
6. V Xcode stiskněte ▶. Při prvním spuštění povolte na iPhonu Nastavení → Obecné → VPN a správa zařízení → vaše Apple ID → Důvěřovat.

S bezplatným Apple ID aplikace po 7 dnech přestane fungovat a stačí ji znovu spustit z Xcode. Placený Apple Developer Program tohle omezení nemá a umožní ji přes TestFlight poslat i kolegům.

## Zkouška bez iPhonu

`swiftc ios/CRM/Model.swift ios/Test/main.swift -o /tmp/crm-test && /tmp/crm-test`; s proměnnými `CRM_API` a `HESLO` projde i místní server. Nikdy ne proti ostrému serveru, zakládá zkušební záznamy.

Řeč se na text převádí službou Applu, může tedy odejít na jeho servery.
