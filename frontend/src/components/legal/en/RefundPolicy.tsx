import LegalLayout, { Clause } from "../LegalLayout";
import { legal } from "../../../services/legal";
import { brand } from "../../../services/brand";
import { refundDays } from "../../../services/premium";

/** A translation of ../RefundPolicy.tsx, which is the one that applies. Change both together. */
export default function RefundPolicy() {
    const mail = <a href={`mailto:${legal.contactEmail}`}>{legal.contactEmail}</a>;
    return <LegalLayout page="refunds" title="Refunds"
        intro={`The games on ${brand.name} are free. The only thing you pay for is the Premium subscription. If you don't like it, we refund the whole amount within ${refundDays} days of the first payment.`}>
        <Clause title={`1. Full refund within ${refundDays} days`}>
            <p>You have <strong>{refundDays} days from the first payment</strong> on a monthly or yearly subscription to ask for the whole amount back. You don't need to give a reason, and it doesn't matter whether you have already used Premium.</p>
        </Clause>

        <Clause title="2. How to ask for a refund">
            <ul>
                <li>Open <a href="https://paddle.net" target="_blank" rel="noreferrer">paddle.net</a> or the link in your receipt, find the order and ask for a refund. Paddle is the seller and handles the payment.</li>
                <li>Or write to us at {mail} from the email you paid with. We will pass the request on to Paddle.</li>
            </ul>
            <p>The money goes back the way you paid. When you see it depends on your bank. After a refund the subscription ends and Premium stops.</p>
        </Clause>

        <Clause title="3. Renewals">
            <p>The subscription renews automatically until you cancel it. You can cancel at any time from “Manage subscription” on the <a href="#/premium">Premium</a> page. Premium stays until the end of the paid period and we don't charge you again.</p>
            <p>Renewal payments are normally not refunded. If you forgot to cancel or were charged by mistake, write to us within {refundDays} days of the payment and we will look into it.</p>
        </Clause>

        <Clause title="4. Your rights">
            <p>These rules don't limit your rights as a consumer, including the right to withdraw from a distance contract under Bulgarian and European law. If the law gives you more, the law applies.</p>
            <p>See also the <a href="#/terms">terms of use</a>, section 8.</p>
        </Clause>
    </LegalLayout>;
}
