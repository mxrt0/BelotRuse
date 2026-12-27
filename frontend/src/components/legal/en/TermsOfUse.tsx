import LegalLayout, { Clause } from "../LegalLayout";
import { legal } from "../../../services/legal";
import { brand } from "../../../services/brand";
import { refundDays } from "../../../services/premium";

/** A translation of ../TermsOfUse.tsx, which is the one that applies. Change both together. */
export default function TermsOfUse() {
    return <LegalLayout page="terms" title="Terms of use"
        intro={`${brand.name} is a site for playing Belote, poker and Santase with friends and strangers. By joining a table or creating an account you accept these terms.`}>
        <Clause title="1. The service">
            <p>The site is provided by <strong>{legal.operatorName}</strong> free of charge, for fun. Nothing on it is played for real money. Poker chips have no value and can't be bought or exchanged for money or prizes. This is not gambling within the meaning of the Bulgarian Gambling Act.</p>
        </Clause>

        <Clause title="2. Account">
            <ul>
                <li>An account is optional. You can also play as a guest.</li>
                <li>Keep your password safe. You are responsible for everything done from your account.</li>
                <li>One person, one account. Accounts can't be transferred.</li>
                <li>You must be at least 14 years old.</li>
            </ul>
        </Clause>

        <Clause title="3. Rules of conduct">
            <p>At the table and in your profile the following are not allowed:</p>
            <ul>
                <li>insulting, vulgar or misleading names and photos, or ones that pretend to be someone else;</li>
                <li>secretly agreeing with other players, using several seats at once, or using programs that play for you;</li>
                <li>attempts to get around the rules, overload the server or access other people's data;</li>
                <li>harassing other players, including through table reactions.</li>
            </ul>
        </Clause>

        <Clause title="4. Breaches">
            <p>If these rules are broken, we may remove a name or photo, end a game, or suspend or delete an account, where possible after a warning.</p>
        </Clause>

        <Clause title="5. Availability">
            <p>We try to keep the site running at all times but can't guarantee it. When the server is updated or restarted, games in progress end. Saved results remain.</p>
        </Clause>

        <Clause title="6. Liability">
            <p>The service is provided as it is. As far as the law allows, we are not liable for lost games, dropped connections or indirect damage from using it.</p>
        </Clause>

        <Clause title="7. Rights to the content">
            <p>The design, code, sounds and texts of the site are ours. The photo you upload stays yours. You allow us to show it to other players until you remove it.</p>
        </Clause>

        <Clause title="8. Premium">
            <p>Premium is an optional paid subscription. It gives more themes for the table and cards, animated emojis, a gold frame around your photo and a longer game history. It gives no advantage in play, ratings, tournaments or against bots.</p>
            <ul>
                <li><strong>Seller.</strong> The order is processed by Paddle.com Market Ltd., which is the seller (merchant of record): it takes the payment, charges VAT and issues the invoice. Paddle's own terms, which you see when ordering, also apply to the payment.</li>
                <li><strong>Price and renewal.</strong> The price including VAT is on the <a href="#/premium">Premium</a> page and is shown again before you pay. The subscription renews automatically for the same period (month or year) until you cancel it. We will tell you in advance about a price change, and the new price applies from the next period.</li>
                <li><strong>Cancelling.</strong> You can cancel the subscription at any time from “Manage subscription” on the Premium page. Premium stays until the end of the period already paid for and then doesn't renew.</li>
                <li><strong>Refunds.</strong> Within {refundDays} days of the first payment you can withdraw and get the whole amount back, without giving a reason and even if you have already used Premium. The details are in <a href="#/refunds">Refunds</a>.</li>
                <li><strong>Private leagues.</strong> Only a player with Premium can create a league. Its members play for free. While the owner has no Premium the league is paused, and its standings are kept.</li>
                <li><strong>Tournament prizes.</strong> Premium days won in the weekly tournaments are free, can't be exchanged for money and can't be transferred. Taking part in the tournaments is free.</li>
                <li><strong>Account.</strong> Premium belongs to your account. Before deleting the account, cancel the subscription so that you are not charged again.</li>
            </ul>
        </Clause>

        <Clause title="9. Changes and applicable law">
            <p>We may change these terms. We will tell you about important changes on the site. Bulgarian law applies. Disputes are settled by the competent Bulgarian court, without limiting your rights as a consumer.</p>
            <p>Contact: <a href={`mailto:${legal.contactEmail}`}>{legal.contactEmail}</a>.</p>
        </Clause>
    </LegalLayout>;
}
