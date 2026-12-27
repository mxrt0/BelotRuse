import LegalLayout, { Clause } from "../LegalLayout";
import { StoredList } from "../StoredList";
import { brand } from "../../../services/brand";

/** A translation of ../CookiePolicy.tsx, which is the one that applies. Change both together. */
const stored = {
    "belotruse_session": "Returns you to your seat at the Belote table if the connection drops. Deleted when you close the tab.",
    "belotruse_poker_session": "The same for the poker table.",
    "belotruse_santase_session": "The same for the Santase table.",
    "belotruse.guest-name": "The name you play with as a guest, so it works in every game. Deleted when you close the tab.",
    "belotruse_mutes": "The players whose reactions you have hidden at the table. Deleted when you leave the table or close the tab.",
    "belotruse_chunk_reload": "A note that the page has already reloaded once after an update of the site, so it doesn't reload again. Deleted at the next successful load.",
    "belotruse.settings": "Your settings: sound, vibration, card order, avatar, colour and theme.",
    "belotruse.language": "The language you chose for the site. There only if you have changed it.",
    "belotruse.auth": "Keeps you signed in. There only if you have signed in.",
    "belotruse.auth-code-verifier": "A one-time key that protects signing in with Google and the new-password link. Deleted once you return to the site."
};

export default function CookiePolicy() {
    return <LegalLayout page="cookies" title="Cookies and storage"
        intro={`${brand.name} doesn't use advertising cookies and doesn't track you across other sites. We keep in your browser only the things the site can't work without, so we don't ask for consent with a banner.`}>
        <Clause title="1. What we keep in your browser">
            <StoredList why={stored} />
            <p>If you turn on notifications, your browser also keeps the address it receives them at and a small script (<span className="font-mono text-xs">sw.js</span>) that shows them. They are deleted when you turn notifications off or sign out.</p>
            <p>All of this is strictly necessary for the service you asked for and therefore doesn't need consent (Art. 5(3) of Directive 2002/58/EC).</p>
        </Clause>

        <Clause title="2. Visit statistics">
            <p>If it is turned on, we use Umami. It counts visits and actions such as “game started” without cookies, without storing IP addresses and without recognising you on your next visit. The data is only in summary form.</p>
        </Clause>

        <Clause title="3. Payment">
            <p>Paddle's script loads only on the Premium page, and only if payments are turned on. When you open an order, Paddle may store data in your browser that the payment can't work without (for example for the order session and protection against fraud). It is strictly necessary for the payment you asked for and is described in Paddle's policy.</p>
        </Clause>

        <Clause title="4. How to clear it">
            <p>You can delete this data from your browser's settings (site data). You will then be signed out and your settings will return to their defaults. If you have an account, they will load again the next time you sign in.</p>
        </Clause>
    </LegalLayout>;
}
