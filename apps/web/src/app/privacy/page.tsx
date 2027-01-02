import type { Metadata } from "next";
import { LegalLink, LegalPage, LegalSection, LegalSubhead } from "@/components/legal/legal-page";
import { AUTHOR, SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "How FreeMathCamp uses personal data. Written for UK law first, and for learners in the EEA, Switzerland, the United States and elsewhere. The course is free. We do not sell personal data or use it for advertising.",
  alternates: { canonical: "/privacy" },
};

const SECTIONS = [
  { id: "short", title: "The short version" },
  { id: "who", title: "Who is responsible" },
  { id: "free", title: "Free, and what that means" },
  { id: "laws", title: "Which laws apply" },
  { id: "data", title: "What we hold" },
  { id: "why", title: "Why we use it" },
  { id: "leagues", title: "Leagues and your username" },
  { id: "notices", title: "Messages we send" },
  { id: "storage", title: "Storage on your device" },
  { id: "sharing", title: "Who else handles it" },
  { id: "transfers", title: "Where the data is" },
  { id: "retention", title: "How long we keep it" },
  { id: "security", title: "How we protect it" },
  { id: "europe", title: "Rights in the UK and Europe" },
  { id: "united-states", title: "Rights in the United States" },
  { id: "elsewhere", title: "Other countries" },
  { id: "age", title: "Age" },
  { id: "changes", title: "Changes" },
  { id: "contact", title: "Contact and complaints" },
] as const;

const list = "list-disc space-y-1.5 pl-5";

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated="2 January 2027"
      sections={SECTIONS}
      lede={
        <>
          <p>
            This policy explains what personal data <span className="text-foreground">FreeMathCamp</span> uses, and why. It covers the website at{" "}
            <LegalLink href={SITE.url}>freemathcamp.app</LegalLink>, the FreeMathCamp app for iPhone and iPad, and the emails and notifications we send. The course is free. We do not take a payment card, sell personal data, or use it for advertising.
          </p>
          <p>
            The same promises are in the <LegalLink href="/terms">Terms</LegalLink>.
          </p>
        </>
      }
    >
      <LegalSection id="short" title="The short version">
        <p>This part is written to be read by anyone, including younger learners. The rest of the page has the detail.</p>
        <ul className={list}>
          <li>You can read every lesson without an account. To practise and save your progress you need one, so we ask for your name, a username and an email address.</li>
          <li>We save your answers and how long you practise, so the course can choose what to show you next.</li>
          <li>Other learners can see your username and your weekly points if you are in a league. They never see your name, your email or your answers. You can leave leagues at any time.</li>
          <li>We do not show ads, sell your data, or follow you around other websites and apps.</li>
          <li>You can download your data, or delete your account and everything in it, in Settings.</li>
          <li>
            If something worries you, or you do not understand something here, email <LegalLink href={`mailto:${AUTHOR.email}`}>{AUTHOR.email}</LegalLink>. If you are under 18, you can ask a parent or guardian to do it with you.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="who" title="Who is responsible">
        <p>
          <span className="text-foreground">{AUTHOR.name}</span> created FreeMathCamp and is the controller of your personal data. He is a private individual, not a company or an organisation. In this policy, “we” means him. He decides why an account exists and what data is needed to run the course. FreeMathCamp is the name of the site. It is not a registered company.
        </p>
        <p>
          Email <LegalLink href={`mailto:${AUTHOR.email}`}>{AUTHOR.email}</LegalLink> for any privacy request. You do not need a special form. If you need a postal address for a formal notice, ask and he will provide one.
        </p>
        <p>
          If the law requires a representative in the United Kingdom or the European Economic Area, we will publish their name and contact details on this page. You can use your rights by writing to us directly. There is no Data Protection Officer, because the course does not meet the tests that require one.
        </p>
      </LegalSection>

      <LegalSection id="free" title="Free, and what that means for your data">
        <p>The lessons, the practice, and saved progress are free. Creating an account does not start a trial or a subscription, and we do not ask for a card.</p>
        <p>We do not sell personal data, rent a marketing list, or show ads. There is no paid tier holding a lesson back. We do not email you about anyone else’s products.</p>
        <p>
          Messages we do send are about this course: confirming your email, security notices about the account, and, unless you turn them off, a small number of practice reminders and occasional news about the course. The <LegalLink href="#notices">messages section</LegalLink> says which is which.
        </p>
      </LegalSection>

      <LegalSection id="laws" title="Which laws apply">
        <p>We offer the course internationally. The rights below follow the law that applies to you. Where more than one law applies, we follow the one that gives you the stronger protection on that point.</p>
        <LegalSubhead>United Kingdom</LegalSubhead>
        <p>
          The UK GDPR and the Data Protection Act 2018 apply if you are in the United Kingdom, including the changes made by the Data (Use and Access) Act 2025. The regulator is the Information Commission, still known as the ICO, which took over from the Information Commissioner’s Office on 30 September 2026. We do not process special-category data, such as health, religion, or biometrics used to identify you, and we do not process criminal-offence data. Part 3 of the Data Protection Act 2018, which covers law enforcement processing, does not apply to this course.
        </p>
        <p>
          The Privacy and Electronic Communications Regulations 2003 cover cookies, similar storage, and electronic mail. The <LegalLink href="#storage">storage section</LegalLink> says what the browser keeps. The <LegalLink href="#notices">messages section</LegalLink> says which emails you can stop.
        </p>
        <LegalSubhead>European Economic Area and Switzerland</LegalSubhead>
        <p>
          The EU General Data Protection Regulation (Regulation (EU) 2016/679) applies when we offer the course to you in the EEA. You can complain to the supervisory authority where you live, where you work, or where you believe a problem happened. In Switzerland the Federal Act on Data Protection applies. The access, correction, deletion, and complaint rights in the UK and Europe section are how you use those laws with us. The ePrivacy rules cover storage on your device in the same way as the UK regulations.
        </p>
        <LegalSubhead>United States and other countries</LegalSubhead>
        <p>
          There is no single US federal privacy law for a course like this. California’s Consumer Privacy Act, as amended by the CPRA, and the similar comprehensive privacy laws in other US states, are in the <LegalLink href="#united-states">United States section</LegalLink>. The Children’s Online Privacy Protection Act protects children under 13. Canada’s PIPEDA, Australia’s Privacy Act, and Brazil’s LGPD are in the <LegalLink href="#elsewhere">other countries section</LegalLink>.
        </p>
      </LegalSection>

      <LegalSection id="data" title="What we hold">
        <p>We collect the data needed to run an account and the course. We do not buy data about you. You can read the public lessons without an account. Your answers are not on those pages.</p>
        <LegalSubhead>Account</LegalSubhead>
        <p>
          Name, username, email address, the time the account was created, and whether the email is confirmed. We also store a daily goal, a learning mode (lessons in order, or every lesson open), a timezone taken from your browser or phone (UTC until then) so reminders arrive in your daytime, your notification choices and reminder hours, whether you take part in leagues, when you finished the short introduction, and when you were last active. If Google sends a picture link, we store the link. We do not analyse the picture.
        </p>
        <p>
          If you sign up with Google or Apple, we suggest a username made from the first part of your email address and some random characters. You can change it before you save it, and later in Settings.
        </p>
        <p>We also keep a dated list of certain changes to the account: a new name, username or password, a change of learning mode, other devices signed out, and progress reset. It records that the change happened, not the old or new value.</p>
        <LegalSubhead>Password</LegalSubhead>
        <p>If you set a password, we store an Argon2id hash. We do not store the password itself. A password has to be at least 10 characters. Links that confirm an email address or reset a password work once. We store a SHA-256 hash of the code in the link, not the code. A confirmation link expires after 24 hours and a reset link after one hour.</p>
        <LegalSubhead>Google</LegalSubhead>
        <p>
          Google sign-in is optional, on the website and in the app. If you use it, we ask Google for the openid, email and profile scopes, and nothing else in your Google account. We receive Google’s user id, your name, a verified email address, and a picture link when Google sends one. An email Google has not verified is not used to create or link an account. The user id stays on the account, so a later change of email still signs you into the same account. We do not receive a password from Google. Google is a separate controller for its own service. Its notice is <LegalLink href="https://policies.google.com/privacy">Google’s privacy policy</LegalLink>.
        </p>
        <p>
          We use what Google sends to create your account, sign you in, and show your name and picture in your own account. We do not sell it, use it for advertising, or use it to train AI models. Our use of information received from Google follows the <LegalLink href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</LegalLink>, including its Limited Use requirements. You can remove FreeMathCamp’s access in your Google Account at any time. That does not delete your FreeMathCamp account, which you can do in Settings.
        </p>
        <LegalSubhead>Apple</LegalSubhead>
        <p>
          Sign in with Apple is optional, and offered in the iPhone and iPad app. We receive Apple’s user id for this app, an email address (your own, or a private relay address if you choose to hide yours), and your name the first time you sign in, if you share it. We also keep a token Apple issues for the sign-in, so that deleting your account can tell Apple to end the app’s access to your Apple ID. We do not receive a password from Apple. Apple is a separate controller for its own service. Its notice is <LegalLink href="https://www.apple.com/legal/privacy/">Apple’s privacy policy</LegalLink>.
        </p>
        <LegalSubhead>Learning record</LegalSubhead>
        <p>Practice is generated for you. For each session we store the course, the lesson, the mode (learn, review or challenge), the problem seeds and difficulty, when it started and finished, and the mastery estimate before and after.</p>
        <p>For each problem we store your answer, whether it was right, how long it took, how many attempts were wrong, whether you used a hint or revealed the solution, a struggle score, and the mastery estimate after that problem. Across a lesson we store mastery, struggle, items seen, clean solves, review timing, and when you last opened the lesson.</p>
        <p>
          While you are signed in, the website and the app measure the time you spend on the course. Time counts only while the page or app is open in front of you and you have used it in the last two minutes: the mouse, keyboard, touch or scroll on the website, or a touch in the app. For each visit we store when it started, when it was last active, and the active time. A new visit starts after 30 minutes away. It is shown to you on your dashboard and progress page, and to us in the admin panel, as time per day, week and month.
        </p>
        <p>
          The progress page is calculated from that record: what you have practised, where you struggle, and what to do next. The daily plan, the difficulty steps, and the review dates are teaching tools. They are not a profile we sell, and they are not used to decide anything outside the course. We do not publish your answers, and we do not offer them as training data.
        </p>
        <LegalSubhead>Notifications</LegalSubhead>
        <p>
          The account can hold short notices: security events, progress milestones, league results, practice reminders and announcements from us. Each one stores a title, a short body, a link, when it was created, whether you have seen, read, kept or dismissed it, and whether it was pushed or emailed. A new sign-in notice includes the device and the IP address. If you allow notifications on a device, we store the address that device’s push service gives us (a browser push endpoint, or an Apple push token in the iPhone and iPad app), the keys needed to send to that address, and a short note of the browser or app. When we send an announcement by hand, we keep a record of which accounts and devices it was sent to and whether it arrived. We also store a random id so a reminder email can turn reminder emails off without signing in. That id is not a password.
        </p>
        <LegalSubhead>Session</LegalSubhead>
        <p>
          A signed-in browser holds a random token in an httpOnly cookie. We store a SHA-256 hash of that token, with an expiry 30 days ahead. The expiry slides forward while you use the course. The app keeps the same kind of token on the device instead of a cookie. With the session we store the IP address and a user-agent string, shortened, so we can show you a new sign-in and so you can sign other devices out. The account also keeps the IP address of the latest sign-in, to compare with the next one. The FreeMathCamp app’s user agent names the app version, the model of the device and its iOS version. When an account is created we also keep, with the account, whether that happened on the website or in the app, how (email, Google or Apple), and the user-agent string of that request, so we can see how people find the course and help with problems on a particular device. Signing out deletes that session on the server and removes the cookie.
        </p>
        <LegalSubhead>App crash reports</LegalSubhead>
        <p>
          The iPhone and iPad app sends a report when it crashes, hangs or hits an error. A report is not linked to your account. The <LegalLink href="#storage">storage section</LegalLink> lists what is in it.
        </p>
        <LegalSubhead>Emails you send us</LegalSubhead>
        <p>If you write to us, we receive your email address, your message and anything you attach. We use them to reply, to deal with your request, and to keep a record of how we dealt with it.</p>
        <LegalSubhead>What you have to provide</LegalSubhead>
        <p>You do not have to give us any of this. Without an email address, a name and a username we cannot open an account, and without an account we cannot save practice. Everything else, such as notifications, leagues, and Google or Apple sign-in, is optional.</p>
        <LegalSubhead>Connection data</LegalSubhead>
        <p>
          Every request to the website and the app’s API passes through Cloudflare to our server. Cloudflare and the server may record an IP address, the time of a request, and ordinary request details such as the browser. We use those records to deliver the course, apply rate limits, and look into abuse. We do not run a separate analytics product, and we do not add those logs to an advertising profile.
        </p>
      </LegalSection>

      <LegalSection id="why" title="Why we use it">
        <p>Each use has a basis in the UK GDPR and the EU GDPR.</p>
        <LegalSubhead>Running the course</LegalSubhead>
        <p>
          Account details, sessions, the learning record, and the notices that make the course work are used to provide the lessons, the practice, the progress page, and the daily plan. The basis is contract, Article 6(1)(b). You ask for an account, and this is the data needed to provide it. The learning record evaluates how the maths is going. That is profiling in the data-protection sense, and it stays inside the course.
        </p>
        <LegalSubhead>Google and Apple sign-in</LegalSubhead>
        <p>When you use the Google or Apple button, we use the profile fields they send so we can open or link your account. The basis is the same contract, limited to that sign-in.</p>
        <LegalSubhead>Security and abuse</LegalSubhead>
        <p>
          We use the account, the session’s IP address and user agent, and short-lived host logs to keep the service up, protect accounts, tell you about a new sign-in, and stop misuse. The basis is legitimate interests, Article 6(1)(f). The interest is a free course that stays available, and an account that stays yours. You can object. We will stop unless we have a compelling reason to continue, such as investigating abuse of the service.
        </p>
        <LegalSubhead>Leagues</LegalSubhead>
        <p>We use your username, your points and your tier to run the weekly tables. The basis is legitimate interests: a little friendly competition that helps people keep practising. Taking part is your choice. Leaving leagues is how you object, and it changes nothing else in the course.</p>
        <LegalSubhead>Improving and fixing the course</LegalSubhead>
        <p>We use the time spent on the course, totals of how lessons are going, where and how an account was created, and app crash reports to see what is working, fix faults, and decide what to build next. The basis is legitimate interests: a course that works and gets better. You can object by emailing us.</p>
        <LegalSubhead>Reminders, summaries and news</LegalSubhead>
        <p>We use your email address and your practice record to send the optional emails described in the next sections. The basis is consent, Article 6(1)(a): these emails are off until you turn them on, and you can withdraw at any time by turning them off or using the unsubscribe link. Accounts opened before this changed in January 2027 had them on unless they were turned off. For those the basis is legitimate interests, helping you keep up a course you joined, and we stop as soon as you object in the same way. Push notifications also rest on consent, which you give on each device and can withdraw there.</p>
        <LegalSubhead>Helping you</LegalSubhead>
        <p>
          {AUTHOR.name} is the only person with access to the admin panel. It shows account details, sign-in devices and IP addresses, practice and time totals, and crash reports. It is used to answer a request for help, keep the service safe, and understand how the course is used. The basis is the contract when you have asked for help, and legitimate interests otherwise.
        </p>
        <LegalSubhead>Legal duties</LegalSubhead>
        <p>We use the data a duty requires when we answer a privacy right, keep a record the law tells us to keep, or send a breach notice. The basis is legal obligation, Article 6(1)(c).</p>
        <p>
          We do not use your data for advertising. If we ever wanted a new use that the law treats as optional, we would ask first, and refusing would leave the course in place.
        </p>
        <LegalSubhead>Decisions about you</LegalSubhead>
        <p>
          A mastery estimate, a review date, and the next lesson in the plan are feedback on practice. They do not affect a job, credit, insurance, an exam board, a school grade, or a legal right. They are not significant decisions under Articles 22A to 22D of the UK GDPR, or decisions covered by Article 22 of the EU GDPR. You can still ask us to explain the record, and you can reset it or delete the account.
        </p>
      </LegalSection>

      <LegalSection id="leagues" title="Leagues and your username">
        <p>
          Leagues are weekly tables of up to 30 learners. They are off for new accounts until you choose to join. Once you have, you are placed in a table straight away, and in later weeks when you solve your first problem. Accounts opened before this changed in January 2027 were in leagues unless they left, and keep the setting they had. You can join or leave in the introduction, on the leagues page, or in Settings.
        </p>
        <p>
          The other learners in your table see your username, your points for the week (XP) and your place. They do not see your name, email, picture, answers, or which lessons you are working on. There is no messaging, and no public profile page.
        </p>
        <p>Choose a username that does not give away who you are. Avoid your full name, your school, your birthday or your contact details.</p>
        <p>We store your tier, and for each week the table you were in, your points, your final place and whether you moved up or down. Leaving takes you out of the current week’s table. Finished weeks stay on your account until you delete it.</p>
      </LegalSection>

      <LegalSection id="notices" title="Messages we send">
        <p>We use Resend to deliver email. The address on the account is the only address we write to.</p>
        <LegalSubhead>About the account</LegalSubhead>
        <p>
          Creating an account with email sends a message so you can confirm the address. The link works once and expires in 24 hours. If someone asks to reset the password, we email a link that works once, for an hour. Security notices are also emailed while the account exists: a new sign-in, Google or Apple linked, a password set or changed, other devices signed out, and course progress reset. These are about access to the account. They are not a mailing list, and they stay on so we can tell you if someone else uses the account. You can stop them by deleting the account.
        </p>
        <LegalSubhead>About practice</LegalSubhead>
        <p>
          Progress notices, such as finishing a lesson, appear in the course and, if you have allowed it, as a push notification. Most are never emailed. Course milestones and weekly league results can be emailed if you ask for that in Settings. A few reminders can be emailed when optional emails are on: a note if you have not started, a note if you have been away, and a weekly summary. Optional emails are off for new accounts until you turn them on, in the introduction on the website or in Settings. Each one includes an unsubscribe link, and mail apps can unsubscribe in one click. Turning them off does not close the account and does not stop security email.
        </p>
        <LegalSubhead>News from FreeMathCamp</LegalSubhead>
        <p>
          Now and then we write to learners ourselves: what is new in the course or the app, an invitation to try the iPhone and iPad app, or a request for a rating. These are only about FreeMathCamp. They follow the same switch as reminder emails, so turning optional emails off in Settings, or using the unsubscribe link in any of them, stops them too, and the introduction on the website offers that choice when you first sign in. We may choose who gets one by how the account uses the course: the website or the app, the version of the app, when the account was created, and when it last practised. We keep a record of which of these emails went to which account and whether it was sent, until the account is deleted.
        </p>
        <p>
          Rarely, a notice about the service itself, such as planned downtime or a change to the terms or this policy, goes to every confirmed address whatever that switch says. It says so in the message, and we do not use it for news.
        </p>
        <p>
          Now and then we also send an announcement as a push notification, such as a new version of the app.
          </p>
          <p>
          In the course itself, account notices are shown regardless. Progress notices and practice reminders follow the switches on the account. Push is sent only after you allow notifications on that device. We do not buy an advertising identifier, and we do not use push for ads.
        </p>
        <p>You can refuse reminder emails and news without losing any lessons or progress. We do not track whether you open an email or click a link in it. The pictures in our emails load from freemathcamp.app, so your mail app’s request for them reaches our server like any other request. We do not send third-party marketing.</p>
      </LegalSection>

      <LegalSection id="storage" title="Storage on your device">
        <p>We do not set advertising cookies, and we do not use a third-party analytics cookie. Because the storage below is there to run the course you asked for, or to remember a display choice on the device, we do not show a consent banner for it.</p>
        <ul className={list}>
          <li>
            <span className="text-foreground">__Host-fmc_session</span> in production, or <span className="text-foreground">fmc_session</span> in development. An httpOnly, SameSite=Lax cookie. In production it is Secure and uses the __Host- prefix. It is the session token. Strictly necessary to stay signed in.
          </li>
          <li>
            <span className="text-foreground">fmc:sound-effects</span> in local storage. Whether practice sounds are on. It stays on the device.
          </li>
          <li>
            <span className="text-foreground">fmc_oauth</span>. A short-lived httpOnly cookie, about 10 minutes, used only while a Google sign-in is in progress, and only on the Google callback path. It holds the check values for that sign-in. It is deleted when the sign-in finishes.
          </li>
          <li>
            <span className="text-foreground">theme</span> in the browser’s local storage. Light, dark, or match the system. It stays on the device. We do not receive it as a field on your account.
          </li>
          <li>
            <span className="text-foreground">fmc-visit</span> in local storage, while you are signed in. A random id for the current visit, your account id, and when you were last active, so tabs open at the same time count as one visit. Only the visit id is sent to us, with the time spent.
          </li>
          <li>
            <span className="text-foreground">fmc:flash</span> in session storage. A one-line message after a full-page redirect, such as account deletion. It is read once and removed.
          </li>
          <li>
            <span className="text-foreground">A Cloudflare security cookie</span>, such as __cf_bm or cf_clearance, if Cloudflare needs to check that a visit is not an automated attack. It is short-lived and used only for security.
          </li>
        </ul>
        <p>
          If you turn on push notifications in a browser, the site also installs a small service worker, a script the browser keeps so it can show them.
          </p>
          <p>
          In the iPhone and iPad app, the session token is kept in the iOS keychain instead of a cookie. The app also keeps your theme and sound choices there, and the date it asked iOS to show Apple’s rating prompt, so it asks only once. iOS can keep keychain items after an app is removed. The app does not ask for your location, camera, microphone, photos or contacts. It has no advertising or analytics SDKs, and it does not track you across other companies’ apps or websites.
        </p>
        <p>
          If the app crashes, hangs or hits an error, it sends us a crash report so we can fix the problem: the error message and where in the code it happened, the app and iOS versions, the device model, the screen that was open, and the link that opened the app, with any codes in that link removed. When the app can’t load your account as it opens, the report also says what iOS gave as the reason and whether the phone had a connection. Crash details iOS collects itself come through Apple’s MetricKit, with no third-party crash service. A report is not linked to your account. It carries a random id the app creates when it is installed, so we can tell one phone’s repeated crash from many phones, and the app keeps that id, the last screen and link, and any report it has not sent yet in the iOS keychain.
        </p>
        <p>A push subscription, if you allow notifications, is stored on our server as described above. The browser or the phone keeps its own copy of that subscription.</p>
      </LegalSection>

      <LegalSection id="sharing" title="Who else handles it">
        <p>We do not sell personal data. We do not share it for cross-context behavioural advertising. The organisations below handle it so the course can run. Hetzner, Cloudflare and Resend are processors. Google and Apple are separate controllers for their own sign-in, and a push service delivers a message you allowed. The list also names the other learners who can see a league table.</p>
        <ul className={list}>
          <li>
            <span className="text-foreground">Cloudflare</span> carries traffic between you and our server, and protects it from attacks. Requests and replies pass through its network, including what you send while signed in. Its notice is <LegalLink href="https://www.cloudflare.com/privacypolicy/">Cloudflare’s privacy policy</LegalLink>.
          </li>
          <li>
            <span className="text-foreground">Hetzner</span> provides the server, in its data centre in Helsinki, Finland. We run the website, the API and the Postgres database on it, so it holds the account and the learning record. Its notice is <LegalLink href="https://www.hetzner.com/legal/privacy-policy/">Hetzner’s privacy policy</LegalLink>.
          </li>
          <li>
            <span className="text-foreground">Resend</span> sends the email described above. It receives the address, the message, and the headers needed to deliver it, including an unsubscribe header on reminder emails and news. Its notice is <LegalLink href="https://resend.com/legal/privacy-policy">Resend’s privacy policy</LegalLink>.
          </li>
          <li>
            <span className="text-foreground">Google</span>, if you choose Google sign-in. A picture link is loaded by your browser from the site that hosts the picture, and that site sees the request.
          </li>
          <li>
            <span className="text-foreground">Other learners in your league</span>, if you take part. They see your username, points and place, as the <LegalLink href="#leagues">leagues section</LegalLink> describes.
          </li>
          <li>
            <span className="text-foreground">Apple</span>, if you choose Sign in with Apple in the app. When you delete your account, we ask Apple to revoke the app’s access to your Apple ID.
          </li>
          <li>
            <span className="text-foreground">A push service</span>, if you allow notifications. That is the service run by the maker of your browser, such as Google, Mozilla, Microsoft or Apple, or Apple Push Notification service on an iPhone. It sees the device address and the message it delivers. We do not give it your learning record as a profile.
          </li>
        </ul>
        <p>
          We use hosts on written terms that require them to act on our instructions, keep the data secure, assist with privacy incidents, delete or return the data when the service ends, and allow the work to be reviewed. That contract is the data processing agreement for this course.
        </p>
        <p>
          {AUTHOR.name} is the controller of learner accounts. He does not process personal data as a school’s, an employer’s, or another organisation’s processor. An account belongs to the person who creates it. We are not a “school official” for the US Family Educational Rights and Privacy Act, and a school record is not created here unless a separate written agreement says so. We do not offer that agreement today.
        </p>
        <p>We disclose data if the law requires it, or to establish or defend a legal claim. Where the law allows us to say so first, we will.</p>
      </LegalSection>

      <LegalSection id="transfers" title="Where the data is">
        <p>Your account and learning record are stored in Helsinki, Finland, on the server Hetzner provides. Finland is in the European Economic Area and follows the EU GDPR, and UK law treats it as giving personal data adequate protection, so no extra transfer tool is needed for data going there from the UK.</p>
        <p>Some data is also handled elsewhere. Cloudflare handles traffic in data centres around the world, usually one near you, and is a United States company. Resend processes email from the United States. A push service delivers from its own network.</p>
        <p>
          When personal data moves from the UK or the EEA to a country without an adequacy decision, we use a transfer tool the law recognises. Cloudflare and Resend state that they are certified under the EU–US Data Privacy Framework and its UK Extension, known as the UK–US data bridge. Their terms also include contract clauses that apply if that certification ends or does not cover a transfer. For the EEA that is the European Commission’s Standard Contractual Clauses. For the UK that is the UK Addendum to the Standard Contractual Clauses. We use hosts whose contracts include those terms. Where a transfer needs supplementary measures, we rely on the ones the contract and the law require, including encryption in transit.
        </p>
        <p>You can ask us which safeguard applies to a transfer, and for a copy of it. We will tell you.</p>
      </LegalSection>

      <LegalSection id="retention" title="How long we keep it">
        <ul className={list}>
          <li>Account, username, linked Google or Apple identity, learning record, time on the course, league results, list of account changes, and notification preferences: until you delete the account in Settings, or until you ask us to delete it.</li>
          <li>Session: 30 days from the last extension, or sooner when you sign out. Sign-out deletes the session.</li>
          <li>IP address of the latest sign-in: until the next sign-in replaces it, or you delete the account.</li>
          <li>Email confirmation link: it works for 24 hours. Its hash is deleted when the link is used. The hash of an unused link stays, and no longer works, until you delete the account.</li>
          <li>Password reset link: it works for one hour. Its hash is deleted when the password is reset, or about a day after it expires.</li>
          <li>Record of announcements and news sent to you: until you delete the account.</li>
          <li>Emails you send us: for as long as we need them to deal with your question, and then for as long as we need a record of a privacy request or complaint.</li>
          <li>Google sign-in check cookie: about 10 minutes.</li>
          <li>Dismissed notices: deleted about 30 days after you dismiss them. Read notices you have not kept: deleted about 180 days after you read them. Notices you keep stay until you dismiss them or delete the account.</li>
          <li>Push subscription: until the push service reports that it is no longer valid, you turn notifications off on that device, or you delete the account.</li>
          <li>App crash reports: deleted 90 days after we receive them.</li>
          <li>Host logs: for the host’s ordinary security retention, separate from your account.</li>
        </ul>
        <p>
          Deleting the account deletes the user and, with it, the sessions, the linked Google or Apple identity, the learning record, the answers, the time records, the league results, the notices, and the push subscriptions. If we had sent a message to a hand-picked list that included you, the list can keep your account’s random id, which no longer leads to anything. The cookie is removed when that deletion signs you out. Display preferences can remain on the device until you clear them. They do not identify the deleted account to us.
        </p>
        <p>If a host keeps backups, they age out on that host’s backup cycle. We do not restore a deleted account into the live course. Resetting course progress clears the learning record for that course and the progress notices. It leaves the account, the time records and past league results in place.</p>
      </LegalSection>

      <LegalSection id="security" title="How we protect it">
        <p>
          The site and the API are served over HTTPS. The database is on a private network and is not open to the internet, and the server accepts web traffic only through Cloudflare. Passwords are hashed with Argon2id. Session tokens are stored as SHA-256 hashes, so a copy of the database is not a list of usable tokens. The session cookie is httpOnly, so scripts on the page cannot read it. Sign-in, sign-up and password reset are rate limited, and a sign-in from a new IP address sends you a notice. The admin panel is limited to one account and checked on the server. Codes in links are removed from crash reports. Google is linked only from a verified email. You can download a JSON copy of the account from Settings, and you can delete the account there. Deletion asks you to type the email on the account, and the password when one is set.
        </p>
        <p>
          If a breach creates a risk to your rights, we will tell the relevant authority and, when the law requires it, tell you. A notice to an authority is due without undue delay and, where feasible, within 72 hours of our becoming aware of the breach, as the UK GDPR and the EU GDPR require.
        </p>
      </LegalSection>

      <LegalSection id="europe" title="Your rights in the UK and Europe">
        <p>If the UK GDPR, the Data Protection Act 2018, or the EU GDPR applies, you can:</p>
        <ul className={list}>
          <li>Be told what we do with your data. This page is that notice.</li>
          <li>Access the personal data we hold about you. Settings can download a JSON file of the account, the learning record, the answers, the time records, and the notices. The file does not yet include your username, league results or sign-in sessions. Email us and we will send you those too.</li>
          <li>Correct it. Settings can change the name, username, password, daily goal, learning mode, and notification choices. To change the email address on the account, email us. Reminder emails can be stopped from the link in the message.</li>
          <li>Delete it. Settings includes Delete account. You can also email us. The <LegalLink href="#retention">retention section</LegalLink> says what deletion covers.</li>
          <li>Restrict what we do with it while a correction or an objection is open.</li>
          <li>Receive a portable copy. The JSON download is that copy. Email us if you need it in another ordinary format.</li>
          <li>Object to processing based on legitimate interests, including the session IP address used for security. We will stop unless we have a compelling legitimate ground, such as an open abuse investigation. Objecting to reminder emails is the unsubscribe link.</li>
          <li>Have a person look again at any decision made about you by automated processing alone that has a legal or similarly significant effect, give your view, and contest it. The learning record does not do that. See the section on why we use the data.</li>
          <li>Withdraw consent where processing is based on consent. The account itself runs on contract, not on consent. Allowing push on a device is a choice you can reverse in the browser or the phone.</li>
          <li>Complain to us, and to a supervisory authority. The <LegalLink href="#contact">contact section</LegalLink> says how. You do not have to complain to us first.</li>
        </ul>
        <p>
          We reply within one month of a request that shows it is from you. If a request is complex, or you send several, the law lets us extend that by up to two further months, and we will tell you within the first month if we do. We may ask you to confirm you control the email on the account before we send the learning record or delete anything. We do not charge for a request the law requires us to meet. A fee or a refusal is reserved for a request that is manifestly unfounded or excessive, which is the limit the UK GDPR and the EU GDPR already set.
        </p>
        <p>These rights sit with the Data Protection Act 2018 and, in the EEA, with the GDPR. This policy does not waive them.</p>
      </LegalSection>

      <LegalSection id="united-states" title="Your rights in the United States">
        <p>
          This section uses “personal information” in the sense of the California Consumer Privacy Act, as amended by the CPRA, and the similar comprehensive privacy laws in other states, including Virginia, Colorado, Connecticut, Utah, Texas, Oregon, and any other US state whose comprehensive privacy law applies to you. We aim this course at learners in the United States as well as the United Kingdom. We do not treat a US learner as outside this policy.
        </p>
        <LegalSubhead>Categories</LegalSubhead>
        <ul className={list}>
          <li>Identifiers: name, username, email, account id, IP address, and a Google or Apple user id if you use one of them. A random unsubscribe id if reminder emails are on.</li>
          <li>Account records: those identifiers, a password hash if you set a password, a picture link if one is stored, timezone, daily goal, and notification preferences.</li>
          <li>Education information you create on the course: answers, problem results, mastery, struggle, review dates, league results, and the progress summary.</li>
          <li>Internet or network activity: requests to the site, host logs, time spent on the course, app crash reports, and the IP address and user agent stored on a session.</li>
          <li>Approximate information you give us: a timezone. We do not collect precise geolocation.</li>
        </ul>
        <p>
          We do not collect government identifiers, financial information, or a purchase history. There is nothing to buy. We do not collect precise geolocation, and we do not use sensitive personal information to infer characteristics about you. The password hash is used only to sign you in.
        </p>
        <LegalSubhead>Sources, purposes, and disclosure</LegalSubhead>
        <p>
          We collect this information from you, and from Google or Apple if you sign in with them. We use it to provide the course, to keep it secure, to send the messages described above, and to meet the law. We disclose it to the hosts named above so they can run the site, the database, and email, and to Google or Apple when you start that sign-in. In a league, other learners in your table see your username and points. We do not disclose personal information to third parties for their own direct marketing. We do not use it to track you across other companies’ apps or websites for advertising.
        </p>
        <LegalSubhead>Sale, sharing, and targeted advertising</LegalSubhead>
        <p>
          We do not sell personal information. We do not share it for cross-context behavioural advertising. We do not use it for targeted advertising. We have no actual knowledge of selling or sharing the personal information of anyone under 16. A browser Global Privacy Control signal is treated as an opt-out of sale, sharing, and targeted advertising. There is no sale, sharing, or targeted advertising to stop, and the signal does not close your account or reduce the course.
        </p>
        <LegalSubhead>Requests</LegalSubhead>
        <p>
          Depending on your state, you can ask us to confirm, access, correct, delete, and provide a portable copy of your personal information. You can opt out of sale, sharing, and targeted advertising. You can appeal a refusal by replying to our email about the request. You will not be charged, and the free course will not be reduced, because you used a privacy right. An authorised agent can ask for you if you show that the agent is allowed to act. We do not offer a financial incentive in exchange for personal information.
        </p>
        <p>
          If you are a California resident you may also ask for the categories of personal information we collected, the categories of sources, the business or commercial purpose, and the categories of third parties we disclose it to. This page is that notice. We will not discriminate against you for exercising these rights. The same email address handles a “do not sell or share” request, a deletion request, and an appeal.
        </p>
        <LegalSubhead>Children in the United States</LegalSubhead>
        <p>
          The Children’s Online Privacy Protection Act applies to personal information from children under 13. The course is not directed at children under 13, and we do not knowingly create an account for a child under 13. If you are a parent and you believe we have, email us and we will delete the account and the information collected with it. We do not condition the course on a child disclosing more information than the course needs, because we do not offer accounts to children under 13.
        </p>
        <LegalSubhead>Email</LegalSubhead>
        <p>
          The CAN-SPAM Act treats promotional email differently from transactional email. Security and confirmation messages are about the account you opened. Reminder emails and news are about this course, they identify FreeMathCamp, and they include a working unsubscribe. We honour an unsubscribe promptly. A postal address for a formal notice is available if you email us.
        </p>
      </LegalSection>

      <LegalSection id="elsewhere" title="Other countries">
        <p>
          Canada’s PIPEDA, Australia’s Privacy Act 1988 and the Australian Privacy Principles, and Brazil’s LGPD give people rights to be told what is collected, to access it, to correct it, and to delete it. In Brazil those rights include information about sharing, a portable copy, and information about the possibility of refusing consent and what that refusal means. If one of those laws applies to you, write to us and we will handle the request under it.
        </p>
        <p>If your country gives you a privacy right this policy has not named, write to us and we will follow the right that binds us.</p>
      </LegalSection>

      <LegalSection id="age" title="Age">
        <p>
          FreeMathCamp starts from the basics and is used by adults and by older school students getting ready for calculus. It is not directed at children under 13. Do not create an account if you are under 13. If you are under 18, a parent or guardian should know you are using it.
        </p>
        <p>
          In the United Kingdom the age of digital consent for an information society service is 13. In the EEA it is between 13 and 16, depending on the country. If you are under the age that applies where you live, a parent or guardian should be the one who agrees to the account. We do not knowingly keep an account for a child under 13. If you are a parent or guardian and you believe we have, email us and we will delete it.
        </p>
        <p>
          The UK Age Appropriate Design Code applies to online services likely to be accessed by children. A maths course that starts at place value can be opened by a child, so we treat the code as relevant and we keep the product inside it:
        </p>
        <ul className={list}>
          <li>The learning record exists to teach. It is not used to advertise, and it is not sold.</li>
          <li>We do not ask for data the course does not need. We do not ask for your age or your school.</li>
          <li>Other learners can see only a username, points and a place in a weekly league. There is no messaging and no public profile page, and a new account is not in a league until its owner joins.</li>
          <li>We do not collect precise location. A timezone is used so a reminder can land in the daytime.</li>
          <li>Your answers and progress are never shown to other learners. Reminder emails can be refused without losing the lessons.</li>
          <li>We do not use nudge patterns to extract extra data. Difficulty and reviews move because of how the practice went.</li>
          <li>The short version at the top of this page is written for younger readers.</li>
          <li>A parent can email us to close an account.</li>
        </ul>
        <p>We do not profile children for advertising.</p>
      </LegalSection>

      <LegalSection id="changes" title="Changes to this policy">
        <p>
          If we change how we use personal data, we will update this page and the date at the top. A change that starts a new use, or that needs a fresh legal basis, will be described before it starts. Keeping the course free is not something we will reverse by editing this policy quietly. A charge would be a separate offer, and the <LegalLink href="/terms">Terms</LegalLink> say you would have to accept it first.
        </p>
      </LegalSection>

      <LegalSection id="contact" title="Contact and complaints">
        <p>
          Email <LegalLink href={`mailto:${AUTHOR.email}`}>{AUTHOR.email}</LegalLink> with a question, a request or a complaint about how we use personal data. You can do this in your own words.
        </p>
        <LegalSubhead>If you complain to us</LegalSubhead>
        <p>
          We will acknowledge a data-protection complaint within 30 days of receiving it, look into it without undue delay, keep you informed while we do, and tell you the outcome. It is free, and it does not affect your account. These are your rights under section 164A of the Data Protection Act 2018.
        </p>
        <LegalSubhead>If you complain to a regulator</LegalSubhead>
        <p>
          In the United Kingdom, complain to the Information Commission (the ICO) at <LegalLink href="https://ico.org.uk/make-a-complaint/">ico.org.uk/make-a-complaint</LegalLink>. In the EEA, complain to the supervisory authority in your country. The European Data Protection Board publishes the <LegalLink href="https://www.edpb.europa.eu/about-edpb/about-edpb/members_en">list of authorities</LegalLink>. In Switzerland, complain to the Federal Data Protection and Information Commissioner. In California, you may also contact the California Privacy Protection Agency. Writing to us does not limit a complaint to an authority.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
