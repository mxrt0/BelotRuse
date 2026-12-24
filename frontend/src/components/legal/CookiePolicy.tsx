import LegalLayout, { Clause } from "./LegalLayout";
import { brand } from "../../services/brand";

const stored = [
    { name: "belotruse_session", where: "sessionStorage", why: "Връща ви на мястото на масата за белот, ако връзката прекъсне. Изтрива се със затваряне на раздела." },
    { name: "belotruse_poker_session", where: "sessionStorage", why: "Същото за покер масата." },
    { name: "belotruse_santase_session", where: "sessionStorage", why: "Същото за масата за сантасе." },
    { name: "belotruse.guest-name", where: "sessionStorage", why: "Името, с което играете като гост, за да важи във всички игри. Изтрива се със затваряне на раздела." },
    { name: "belotruse_mutes", where: "sessionStorage", why: "Играчите, чиито реакции сте скрили на масата. Изтрива се, когато напуснете масата или затворите раздела." },
    { name: "belotruse_chunk_reload", where: "sessionStorage", why: "Бележка, че страницата вече се презареди веднъж след обновяване на сайта, за да не се презарежда отново. Изтрива се при следващото успешно зареждане." },
    { name: "belotruse.settings", where: "localStorage", why: "Вашите настройки: звук, вибрация, подредба на картите, аватар, цвят и тема." },
    { name: "belotruse.auth", where: "localStorage", why: "Държи ви влезли в профила. Има го само ако сте влезли." },
    { name: "belotruse.auth-code-verifier", where: "localStorage", why: "Еднократен ключ, който пази входа с Google и линка за нова парола. Изтрива се, щом се върнете на сайта." }
];

export default function CookiePolicy() {
    return <LegalLayout page="cookies" title="Бисквитки и съхранение"
        intro={`${brand.name} не използва рекламни бисквитки и не ви проследява из други сайтове. Пазим в браузъра ви само нещата, без които сайтът не може да работи, затова не ви питаме за съгласие с банер.`}>
        <Clause title="1. Какво пазим в браузъра ви">
            <dl className="divide-y divide-felt-700 rounded-xl border border-felt-700">
                {stored.map(item => <div key={item.name} className="px-4 py-3">
                    <dt className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="font-mono text-xs text-ink">{item.name}</span>
                        <span className="text-xs text-muted">{item.where}</span>
                    </dt>
                    <dd className="mt-1 text-sm">{item.why}</dd>
                </div>)}
            </dl>
            <p>Ако включите известия, браузърът пази и адреса, на който ги получава, и малък скрипт (<span className="font-mono text-xs">sw.js</span>), който ги показва. Изтриват се, щом ги изключите или излезете от профила си.</p>
            <p>Всичко това е строго необходимо за услугата, която сте поискали, и затова не изисква съгласие (чл. 5, ал. 3 от Директива 2002/58/ЕО).</p>
        </Clause>

        <Clause title="2. Статистика за посещенията">
            <p>Ако е включена, ползваме Umami. Тя брои посещенията и действия като „започната игра“ без бисквитки, без да пази IP адреси и без да ви разпознава при следващо посещение. Данните са само обобщени.</p>
        </Clause>

        <Clause title="3. Плащане">
            <p>Скриптът на Paddle се зарежда само на страницата „Премиум“, и то само ако плащанията са включени. Когато отворите поръчка, Paddle може да запише в браузъра ви данни, без които плащането не работи (например за сесията на поръчката и защита от измами). Те са строго необходими за плащането, което сте поискали. Описани са в политиката на Paddle.</p>
        </Clause>

        <Clause title="4. Как да ги изчистите">
            <p>Можете да изтриете тези данни от настройките на браузъра си (данни за сайта). Тогава ще бъдете отписани от профила, а настройките ви ще се върнат по подразбиране. Ако имате профил, ще се заредят отново при следващия вход.</p>
        </Clause>
    </LegalLayout>;
}
