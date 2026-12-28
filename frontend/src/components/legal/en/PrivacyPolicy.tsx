import LegalLayout, { Clause } from "../LegalLayout";
import { legal } from "../../../services/legal";

/** A translation of ../PrivacyPolicy.tsx, which is the one that applies. Change both together. */
export default function PrivacyPolicy() {
    const mail = <a href={`mailto:${legal.contactEmail}`}>{legal.contactEmail}</a>;
    return <LegalLayout page="privacy" title="Privacy policy"
        intro="This page explains what data we keep, why and for how long, and how you can see or delete it. You can also play without an account: then we keep nothing that identifies you once the table closes.">
        <Clause title="1. Who is responsible for the data">
            <p>The controller of your personal data is <strong>{legal.operatorName}</strong>. For any question or request about your data, write to {mail}.</p>
        </Clause>

        <Clause title="2. What data we collect">
            <p><strong>As a guest</strong> you enter only a name for the table. It is kept in the server's memory while the table exists and disappears with it. Your settings (sound, theme and so on) stay in your browser, together with a temporary key that returns you to your seat if the connection drops. There is more on the <a href="#/cookies">Cookies and storage</a> page.</p>
            <p><strong>With an account</strong> we also keep:</p>
            <ul>
                <li>your email and password: sign-in is handled by Supabase, and the password is stored only as a cryptographic hash;</li>
                <li>if you sign in with Google: the email and name from your Google account (we don't take the photo). Your Google password never reaches us;</li>
                <li>your name in the games and when you last changed it, your avatar, colour and table settings;</li>
                <li>a photo, if you upload one (cropped to 256×256 pixels);</li>
                <li>the history of the games you played: date, game, players (the names they sat down with), result and places;</li>
                <li>your Belote rating: a number worked out from your results in matches without bots, its highest value and the number of matches;</li>
                <li>achievements: which ones you have earned and when, and how far you are with the rest. The earned ones are shown on your player page; the dates and progress are seen only by you;</li>
                <li>who may open your player page, and its address, which is random and reveals nothing about your account;</li>
                <li>the daily challenge: on which days you played for it, how far you got and when you completed it. Your streak is worked out from those days. Only you see them;</li>
                <li>friends: your friend code, friend requests and who your friends are;</li>
                <li>blocked players: whom you have blocked. They are not told about it;</li>
                <li>messages to friends: the text, who sent it to whom, when, and whether it has been read. We keep them for 30 days, then they are deleted automatically. Only you and your friend see them; if either of you ends the friendship or blocks the other, the conversation is hidden for both;</li>
                <li>weekly tournaments: your points, games and wins in every tournament you play in, and trophies for the first three places. A tournament's standings show your name and photo to everyone;</li>
                <li>private leagues: which leagues you are in, when you joined and your points for each month. The members of a league see your name, photo and points in it;</li>
                <li>Premium: whether and until when you have Premium, the subscription and customer identifiers in Paddle, and the state of the subscription. Your card details never reach us: you enter them with Paddle;</li>
                <li>notifications, if you turn them on: the address your browser gives you for receiving them, the keys for encrypting them, the language of the site and what you want to be notified about. They are deleted when you turn notifications off, when you sign out on that device, or when the browser no longer accepts them;</li>
                <li>reports: when you report a player, we keep whom, in which game, the reason and when. We use them only to review breaches; the reported player doesn't learn who sent the report.</li>
            </ul>
            <p><strong>Table chat.</strong> Messages in the table chat are not written to the database: the server keeps the last 50 in its memory while the table exists and forgets them when it closes. Everyone at the table and the spectators can see them.</p>
            <p><strong>Technical data.</strong> The hosting records IP addresses and requests in short server logs to protect the service from abuse. While your table is open, the server remembers the address it was created from, to limit the number of tables from one place. This is not stored. If turned on, we also collect error reports without names or IP addresses, and summary visit statistics without cookies and without tracking you between sites.</p>
        </Clause>

        <Clause title="3. What we use it for and on what basis">
            <ul>
                <li>To make your account work: sign-in, saved settings, photo, statistics and leaderboard. Basis: a contract, that is, the terms you accept when you sign up (Art. 6(1)(b) GDPR).</li>
                <li>For security, fixing errors and improving the site using summary data. Basis: legitimate interest (Art. 6(1)(f) GDPR).</li>
            </ul>
            <p>We don't sell data, show personalised ads or profile players.</p>
        </Clause>

        <Clause title="4. What others see">
            <p>Your name, avatar and photo are seen by the people at the table, by spectators and on the public leaderboard. If you have played at least five games without bots, it also shows how many games you have played and won. Your Belote rating and rank are shown on the leaderboard and next to your name at the table. What you write in the table chat is seen by the people at the table and the spectators; messages to a friend are seen only by that friend. Only your friends can see whether you are online and at which table you sit; people you have played with may see you among their friend suggestions. Your email is not shown anywhere.</p>
            <p><strong>Player page.</strong> Players with an account can open your page: name, avatar or photo, rank, games and wins per game, achievements earned and tournament places. It has no game history, friends, email or when you were last on the site. In “Edit profile” you choose whether all signed-in players, only your friends or nobody can see it. A player you have blocked can't open it.</p>
        </Clause>

        <Clause title="5. Who processes the data for us">
            <ul>
                <li><strong>Render</strong>: hosting of the site and the server (EU, Frankfurt);</li>
                <li><strong>Supabase</strong>: sign-in and database ({legal.databaseRegion});</li>
                <li><strong>Resend</strong>: sends the account emails (confirmation and new password) and processes your address and the text of the email (USA);</li>
                <li><strong>Sentry</strong>: error reports, if turned on;</li>
                <li><strong>Google, Mozilla, Microsoft or Apple</strong>, depending on your browser: deliver notifications, if you turn them on. Their content is encrypted and only your browser can read it;</li>
                <li><strong>Umami</strong>: visit statistics without cookies, if turned on;</li>
                <li><strong>Paddle</strong>: the payment for Premium, if you buy it. Paddle is the seller (merchant of record) and processes the payment data (name, email, country, card details) as a separate controller, under its own privacy policy. From Paddle we receive only whether the subscription is active and until when.</li>
            </ul>
            <p>There is a data processing agreement with each of them. Where data leaves the EU, the European Commission's standard contractual clauses are used.</p>
        </Clause>

        <Clause title="6. How long we keep it">
            <p>We keep account data for as long as you have the account. When you delete it, we immediately delete the email, password, name, settings, photo, rating, tournament points and trophies, the subscription record, friendships and messages to friends, blocks, and the reports you made or that were made about you. In other players' history, the games they played with you keep only the name you sat down with, with no link to your account. Messages to friends are deleted after 30 days. Server logs are kept for up to 30 days.</p>
        </Clause>

        <Clause title="7. Your rights">
            <p>You have the right of access, correction, deletion, restriction of processing, portability and objection. You can use most of them yourself from the <a href="#/profile">Profile</a> page:</p>
            <ul>
                <li><strong>Download my data</strong> gives you everything we keep about you in a JSON file;</li>
                <li><strong>Delete account</strong> removes the account for good.</li>
            </ul>
            <p>For anything else write to {mail}. We answer within one month. You also have the right to complain to the Bulgarian Commission for Personal Data Protection (<a href="https://www.cpdp.bg" target="_blank" rel="noreferrer">cpdp.bg</a>).</p>
        </Clause>

        <Clause title="8. Children">
            <p>You can create an account if you are at least 14 years old. Younger children can play as guests.</p>
        </Clause>

        <Clause title="9. Changes">
            <p>If we change this policy in an important way, we will announce it on the site. The date at the top shows the latest version.</p>
        </Clause>
    </LegalLayout>;
}
