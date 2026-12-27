"""Find jobs whose work software could do.

The idea comes from section 11.5 of the Solvenation plan: "if many people are hired to do the same manual
task, it can probably be automated". This file looks for that routine work in a job ad.

How it decides (no AI, no API call, same answer every time):

  1. TITLE     Does the title name routine work?      "Data Entry Operator" -> 60 points
                                                      "Telecaller" (part routine) -> 40 points
                                                      "Account Executive" (can mean two things) -> 20 points
  2. AD TEXT   Which routine tasks does the ad name?  each different one -> +10 points (max 40)
  3. MINUS     manager or team lead -> fewer points; so do sales, marketing, HR ... if the title has no routine work
  4. BLOCKED   People who build software, care for people, teach, or do physical work are never matched,
               even if the ad has a matching word ("Backend Developer", "ASIC Verification Engineer").

  the title is routine work, 60 points or more -> "most"   the main work looks routine
  40 points or more                            -> "part"   some of the work looks routine
  less than 40                                 -> not shown in the "work software could do" list

Every match keeps words from the ad ("evidence"), so a person can check why a job is listed.
To tune it: change TASKS, BLOCKED_TITLE or LEADING_TITLE below, then run  python -m jobs export
(all saved jobs are checked again; no API call is used).

How good is it? Checked in December 2026 on public Indian job ads from December 2024 that were not used to write
the rules (title + skill words): of 91 clear matches 87 were right, and it found about 8 of 10 routine jobs.
Claude (AI) marked the answers, so treat this as a good hint, not as proof. It says "this work looks routine";
it never says that a person can be replaced.
"""
from __future__ import annotations

import html
import re
from dataclasses import dataclass, field

MOST, PART = "most", "part"
MOST_FROM, PART_FROM = 60, 40
CORE, MIXED, HINT = 60, 40, 20  # points for a title
PER_PHRASE, MAX_TEXT = 10, 40  # points for the ad text
TEXT_ONLY_MIN = 4             # without a matching title, the ad must name at least this many routine tasks


@dataclass(frozen=True)
class Task:
    key: str
    label: str                  # plain words, shown on the website
    idea: str                   # "What could be built", one line
    core: tuple[str, ...] = ()  # titles where this is the main work
    mixed: tuple[str, ...] = ()  # titles where this is part of the work
    hint: tuple[str, ...] = ()  # titles that can mean this work: the ad text must also name two routine tasks
    text: tuple[str, ...] = ()  # phrases in the ad
    core_re: re.Pattern = field(init=False, repr=False, compare=False)
    mixed_re: re.Pattern = field(init=False, repr=False, compare=False)
    hint_re: re.Pattern = field(init=False, repr=False, compare=False)
    text_res: tuple[re.Pattern, ...] = field(init=False, repr=False, compare=False)

    def __post_init__(self):
        object.__setattr__(self, "core_re", _any(self.core))
        object.__setattr__(self, "mixed_re", _any(self.mixed))
        object.__setattr__(self, "hint_re", _any(self.hint))
        object.__setattr__(self, "text_res", tuple(re.compile(rf"\b(?:{p})\b") for p in self.text))


def _any(patterns: tuple[str, ...]) -> re.Pattern:
    return re.compile(rf"\b(?:{'|'.join(patterns)})\b") if patterns else re.compile(r"(?!)")


# Text is made simple first (see simplify): small letters, no punctuation, "back-office" -> "back office".
_THE = r"(?:the |all |of |our |various |daily |day to day |their )*"

TASKS: tuple[Task, ...] = (
    Task(
        "data_entry", "Data entry and typing",
        "A form, scanner or voice typing app that fills in the records, so a person only checks them.",
        core=(r"data entry", r"data (?:entry )?operators?", r"data (?:punching|feeding|encoder|processing)",
              r"data process(?:or|ing)? (?:executive|associate|operator)", r"typists?", r"computer operators?",
              r"transcription(?:ist)?s?", r"digiti[sz]ation"),
        mixed=(r"medical cod(?:ing|ers?)",),
        text=(r"data entry", r"data (?:punching|feeding|updation|updating|uploading|cleaning|collation|processing)",
              rf"enter(?:ing)? {_THE}(?:data|details|information|records|orders|entries)",
              r"typing (?:speed|skills|work|knowledge)|words per minute|\d+ ?wpm",
              rf"updat(?:e|es|ing) {_THE}(?:customer |client |employee )?(?:records?|databases?|data|crm|systems?|registers?|spreadsheets?|excel)",
              rf"maintain(?:ing|s)? {_THE}(?:customer |client |employee |proper |accurate )?(?:records?|databases?|data|registers?|spreadsheets?|excel)",
              r"copy (?:and )?paste|form filling|digiti[sz](?:e|ing|ation)|scann(?:ing|ed) (?:of )?documents?",
              r"transcri(?:be|bing|ption)"),
    ),
    Task(
        "office_paperwork", "Back office paperwork",
        "Online forms with automatic filing, so papers are not typed and sorted by hand.",
        core=(r"back ?office", r"back ?end (?:executives?|process|operations?|coordinator|support|associate|staff|assistant)",
              r"back ?end$", r"office clerk", r"clerks?", r"non voice"),
        mixed=(r"process (?:associates?|executives?)", r"admin(?:istration|istrative)? (?:assistants?|executives?|coordinators?|officer|associate)",
               r"(?<!front )office (?:executive|administrator|coordinator|admin|assistant)", r"operations? (?:executive|associate|assistant)",
               r"document(?:ation)? (?:executive|assistant|coordinator|officer)", r"(?:export|import|shipment|shipping) documentation",
               r"virtual assistant", r"^administration$", r"transaction processing"),
        hint=(r"operations", r"processors?", r"administrators?", r"logistics executive"),
        text=(r"back ?office", r"back ?end (?:work|operations?|process|support|activities)", r"non voice",
              r"(?<!return )(?<!returns )(?<!tax )(?<!tds )(?<!gst )filing|clerical|paper ?work|record keeping",
              rf"maintain(?:ing)? {_THE}(?:files|documents|documentation|filing)",
              r"photocopy(?:ing)?|courier|petty cash|stationery"),
    ),
    Task(
        "document_check", "Checking documents",
        "An app that reads each document and points out what is missing or wrong.",
        core=(r"document(?:s|ation)? (?:verification|specialist|checker|controller|processing|scrutiny|collection)",
              r"v?kyc", r"claims? process(?:ing|or)", r"scrutiny", r"verification (?:executive|officer|specialist|associate)"),
        hint=(r"settlements? (?:executive|officer|associate)", r"bgv|background verification"),
        text=(r"documents? (?:verification|check|checking|review|processing|collection|scrutiny)",
              rf"verif(?:y|ying|ication of) {_THE}(?:customer |client )?(?:documents?|kyc|applications?|details|data|forms|records|information|bills)",
              r"kyc", r"scrutin(?:y|i[sz]e|i[sz]ing)",
              rf"check(?:ing)? {_THE}(?:documents?|forms|applications?|papers)",
              rf"process(?:ing)? {_THE}(?:insurance |medical |loan )?(?:claims?|applications?|documents?|forms)",
              r"(?:claims?|application|loan) processing"),
    ),
    Task(
        "bills_accounts", "Bills and account entries",
        "A tool that reads bills, makes the entries and matches them with payments.",
        core=(r"billing (?:executives?|operators?|clerk|associate|assistant|staff|process)", r"medical billing", r"billing$",
              r"accounts? payables?", r"accounts? receivables?", r"invoic(?:e|ing) (?:processing|executive|associate|process)",
              r"payroll (?:executives?|process(?:ing|or)?|associates?|specialist|assistant)", r"book ?keep(?:er|ing)",
              r"reconciliations?", r"recon", r"tally (?:operator|executive)"),
        mixed=(r"accounts (?:executives?|officer|clerk|trainee|associate)", r"accounts? assistants?",
               r"record to report|(?:procure|purchase) to pay|order to cash|r2r|rtr|p2p|ptp|o2c", r"(?:ar|ap) (?:specialist|associate|executive|analyst)", r"accountants?", r"accounts?(?: and)? finance executive",
               r"finance and accounts? executive", r"payroll", r"assistant accountant", r"accounts"),
        hint=(r"account executives?", r"accounting", r"finance", r"tax(?:ation)?", r"otc"),
        text=(r"invoice (?:processing|entry|generation|preparation|booking|verification)|invoicing",
              rf"(?:process|prepar|generat|rais|check)(?:e|es|ing)? {_THE}(?:vendor |supplier |purchase |sales |customer )*(?:invoices?|bills|billing)",
              r"billing", r"reconcil(?:e|es|ing|iations?)", r"accounts? payables?", r"accounts? receivables?",
              r"tally", r"journal (?:entries|entry|vouchers?)|vouchers?|day book|cash book|accounting entries|passing entries",
              r"ledgers?|book ?keeping", r"(?:gst|tds|vat|service tax|sales tax)(?: returns?| filing)?",
              r"payroll processing|process(?:ing)? (?:of )?payroll|salary processing|payment posting"),
    ),
    Task(
        "reports", "Routine reports",
        "A dashboard that collects the numbers and sends the daily report on its own.",
        core=(r"mis(?: executives?| coordinator| officer| associate| assistant)?", r"mis report(?:s|ing)?",
              r"report(?:s|ing)? (?:executive|associate|administrator)"),
        mixed=(r"mis analyst", r"client reporting", r"reporting anal?yst"),
        text=(r"mis(?: reports?| reporting)?", r"(?:daily|weekly|monthly)(?: and (?:daily|weekly|monthly))? (?:mis |sales |status |activity |progress )?reports?",
              rf"(?:prepar|generat|creat|send|maintain|compil)(?:e|es|ing|ation of|ion of)? {_THE}(?:weekly |monthly |mis |sales |management |and |periodic |status |regular )*reports?",
              r"report (?:generation|preparation)", r"pivot(?: tables?)?|v ?look ?ups?|h ?look ?ups?", r"advanced? (?:ms )?excel|excel reports?"),
    ),
    Task(
        "calls", "Routine calls and reminders",
        "WhatsApp or SMS reminders with a call list, so people only make the calls that need a person.",
        mixed=(r"tele ?call(?:ers?|ing)", r"tele ?call", r"tele ?market(?:ing|ers?)", r"tele ?sales", r"outbound (?:process|calling|calls?|voice)",
               r"calling (?:executive|agent)", r"collections? (?:associate|executive|process|agent|specialist)", r"(?:us|credit card|payment|fees?) collections?", r"ar call(?:ers?|ing)", r"phone banking",
               r"appointment (?:setter|fixing)"),
        hint=(r"outbound", r"recovery (?:executive|specialist|officer)", r"collections?", r"calling"),
        text=(r"outbound(?: calls?| calling| process)?", r"cold call(?:s|ing)?", r"tele ?call(?:ing|ers?|s)?|tele ?marketing|tele ?sales",
              rf"(?:call|calling) {_THE}(?:existing |new |potential |prospective )?(?:customers?|clients?|leads|prospects|candidates)",
              r"mak(?:e|ing) (?:outbound |phone )?calls",
              r"follow(?:ing)? ups? (?:calls?|with (?:the |existing |potential )?(?:customers?|clients?|leads?))",
              r"(?:payment |fee )?remind(?:er|ers|ing)(?: calls?)?|feedback calls?|collection calls?",
              r"fix(?:ing)? appointments?|appointments? (?:fixing|setting)"),
    ),
    Task(
        "questions", "Answering the same questions",
        "A chat helper on WhatsApp or the website that answers the common questions.",
        core=(r"(?:chat|email|e mail) (?:process|support|executive|associate)", r"non voice"),
        mixed=(r"customer (?:care|support|service|services|relations?)(?: (?:executives?|associates?|representatives?|officers?|agents?|advisors?|process|specialist))?",
               r"(?:inbound|domestic|international|semi|technical|uk|us|australian|telecom|blended) (?:voice|process|bpo)",
               r"voice (?:process|support|and non voice)", r"call cent(?:er|re)", r"bpo", r"csrs?", r"cces?", r"help ?desk(?: (?:executive|associate|coordinator))?",
               r"tech(?:nical)? support(?: (?:executives?|associates?|officers?|representatives?))?",
               r"(?:member|patient|user|student) (?:support|care|services?) (?:executives?|associates?|representatives?|officers?)"),
        hint=(r"voice", r"inbound", r"(?:guest|client) (?:relations?|services?)(?: (?:executive|associate|officer))?", r"support (?:executive|associate|officer)"),
        text=(r"inbound(?: calls?| process)?",
              r"answer(?:ing)? (?:the |all |customer |client |incoming |inbound |phone |telephone )*(?:calls?|queries|questions|inquiries|enquiries|phones?)",
              r"(?:resolv|handl|respond|attend|solv)(?:e|es|ing)?(?: to)? (?:the |all |of |customer s? ?|customers |client |clients |inbound |incoming |guest |user )*(?:queries|query|calls|complaints|enquiries|inquiries|e ?mails?|issues|requests)",
              r"customer (?:queries|query|enquiries|inquiries|complaints)", r"(?:chat|email|e mail) (?:support|process)",
              r"voice process|semi voice|blended process", r"call cent(?:er|re)|bpo"),
    ),
    Task(
        "bookings", "Bookings and front desk",
        "An online booking page with automatic reminders and a visitor list.",
        mixed=(r"receptionists?", r"reception", r"front (?:office|desk)(?: (?:executives?|assistants?|associate|administrator|staff))?",
               r"appointment (?:coordinator|scheduler)", r"scheduling (?:executive|coordinator)", r"secretary",
               r"(?:executive|personal) (?:assistant|secret[ao]ry)", r"(?:pa|ea) to",
               r"(?:reservations?|ticketing)(?: and ticketing)?(?: (?:executives?|agents?|associate|officer|staff))?"),
        text=(rf"schedul(?:e|es|ing) {_THE}(?:appointments?|meetings?|interviews?|visits?)",
              rf"(?:book|booking|manag|coordinat)(?:e|es|ing)? {_THE}(?:appointments?|meetings?|travel|tickets?|hotels?)",
              r"appointments? (?:booking|scheduling)|calendar(?: management)?|travel (?:arrangements?|bookings?|desk)",
              r"visitors?(?: register| management| log)?", r"front (?:desk|office)|reception",
              r"attendance(?: records?| register| management)?|roster|leave records?", r"epabx|switch ?board|telephone calls"),
    ),
    Task(
        "orders_stock", "Orders and stock records",
        "A stock app with barcode scanning that updates orders and stock together.",
        core=(r"order (?:processing|entry|punching)(?: executive| associate)?", r"inventory (?:executive|associate|clerk|assistant|coordinator)",
              r"stock (?:clerk|executive|assistant)"),
        mixed=(r"store ?keeper", r"stores? (?:in ?charge|assistant|officer|clerk)", r"stores executive", r"dispatch (?:executive|assistant|clerk|coordinator|incharge)",
               r"purchase (?:assistant|coordinator|clerk)", r"sales coordinators?", r"order management executive"),
        text=(rf"order (?:processing|entry|booking|punching)|(?:process|processing) {_THE}(?:sales |purchase |customer )*orders?",
              r"stock (?:registers?|records?|statements?|updates?|updation|taking|entry|entries|maintenance|reports?)",
              rf"inventory (?:records?|updates?|management|control|reports?)|maintain(?:ing)? {_THE}(?:stocks?|inventory)",
              r"grn|goods receipt|delivery challans?|challans?|e way bills?", r"purchase orders?|po (?:creation|preparation)|raising po",
              r"dispatch (?:details|documents?|entry|planning|schedule)", r"bar ?cod(?:e|es|ing)"),
    ),
    Task(
        "listings", "Product listings",
        "A tool that fills every shopping site from one product sheet.",
        core=(r"catalog(?:ue|uing|ing)?(?: management)?(?: executive| associate| specialist| assistant)?",
              r"(?:product|online|marketplace) listing(?: executive)?", r"e ?commerce (?:executive|associate|assistant|operations executive)",
              r"listing executive"),
        text=(r"product (?:listings?|uploads?|uploading|data|descriptions?|catalog(?:ue)?s?)|list(?:ing)? (?:of )?products?",
              r"catalog(?:ue|uing|ing)?s?(?: management)?", rf"upload(?:ing)? {_THE}(?:products?|images?|catalog(?:ue)?s?)",
              r"seller (?:central|panel|support)", r"skus?", r"(?:online |e ?commerce )market ?places?"),
    ),
    Task(
        "lists", "Collecting lists and leads",
        "A tool that gathers the list from sources that allow it and removes repeats.",
        core=(r"data (?:mining|collection|research)(?: executive| associate)?", r"web research(?:er)?", r"internet research(?:er)?"),
        mixed=(r"lead generation(?: executive| associate| specialist)?",),
        text=(r"lead generation|generat(?:e|ing) (?:new |quality |sales )?leads", r"data (?:mining|collection|extraction)",
              r"(?:web|internet|online|secondary) (?:research|search|browsing)",
              rf"collect(?:ing)? {_THE}(?:data|information|details)",
              r"(?:build|building|prepare|preparing|create|creating) (?:the |a )?(?:lists?|databases?|contact lists?|mailing lists?)",
              r"linkedin (?:search|research)|sales navigator"),
    ),
)
TASKS_BY_KEY = {t.key: t for t in TASKS}

# Never matched: the job is to build software, use professional judgement, care, teach, or do physical work.
BLOCKED_TITLE = _any((
    # builds or runs software and electronics
    r"developers?", r"development engineers?", r"programmers?", r"programming", r"software", r"engineers?", r"engineering",
    r"architects?", r"devops", r"full ?stack", r"front ?end", r"testers?", r"testing", r"test (?:lead|analyst|manager)",
    r"dba", r"database admin\w*", r"system admin\w*", r"network\w*", r"asic", r"soc", r"vlsi", r"embedded", r"firmware",
    r"data scien\w+", r"machine learning", r"rpa", r"automation", r"java", r"php", r"python", r"dot ?net", r"android", r"ios",
    r"abap", r"^sap", r"oracle", r"informatica", r"hadoop", r"cloud", r"technical (?:lead|architect|consultant)", r"(?:techno ?)?functional", r"peoplesoft",
    r"scrum", r"l[1-4]", r"ui ux", r"ux", r"web design\w*",
    # professional judgement, research, teaching, care
    r"scientists?", r"professors?", r"lecturers?", r"facult(?:y|ies)", r"teachers?", r"tutors?", r"trainers?", r"training",
    r"counsell?ors?", r"coach", r"principal", r"doctors?", r"nurses?", r"nursing", r"physio\w*", r"pharmacists?", r"surgeons?",
    r"dentists?", r"medical (?:officer|representative|advisor)", r"clinical research\w*", r"lawyers?", r"advocates?", r"legal",
    r"company secretary", r"(?<!document )(?<!documents )controllers?", r"(?:chartered|charted|cost) accountants?", r"ca", r"cfo", r"ceo", r"coo", r"cto", r"actuar\w+", r"auditors?",
    r"journalists?", r"reporters?", r"editors?", r"sub editors?", r"writers?", r"copy ?writers?", r"designers?", r"animators?",
    r"photographers?", r"videographers?", r"translators?", r"interpreters?", r"strategists?", r"economists?",
    # physical work
    r"drivers?", r"riders?", r"delivery (?:boys?|executives?|associates?|partners?|persons?)", r"chefs?", r"cooks?", r"waiters?",
    r"stewards?", r"food and beverages?", r"f and b", r"kitchen", r"culinary", r"bar ?tenders?", r"baristas?", r"housekeep\w+", r"security (?:guards?|officers?|supervisors?)", r"watchm[ae]n",
    r"guards?", r"electricians?", r"plumbers?", r"welders?", r"fitters?", r"mechanics?", r"technicians?", r"cnc", r"vmc",
    r"machine operators?", r"pickers?", r"packers?", r"loaders?", r"helpers?", r"labou?rs?", r"tailors?", r"beauticians?",
    r"stylists?", r"cabin crew", r"field (?:sales|executive|officer|boy|work|staff|assistant)", r"supervisors?", r"foreman",
    r"office boys?", r"peons?",
    # finds or manages other people
    r"recruiters?", r"recruitments?", r"talent acquisition", r"head", r"director", r"president", r"vice president", r"a?vp",
    r"general manager", r"[ad]?gm", r"store managers?", r"branch managers?", r"project managers?", r"product managers?", r"sales managers?",
    r"area managers?", r"operations? managers?", r"relationship (?:managers?|officers?|executives?)", r"key accounts?",
    r"account managers?", r"business analysts?", r"quality (?:analysts?|auditors?|assurance|control)", r"consultants?", r"sme",
))

# Leading people needs judgement: always fewer points.
LEADING_TITLE = _any((r"managers?", r"mgr", r"team lead(?:er)?s?", r"tl", r"lead(?! gen)", r"(?<!\d )am"))
LEADING_MINUS = 25
# These words lower the points only when the title itself names no routine work ("Tele Sales" stays a telecaller).
OTHER_TITLE = _any((
    r"sales", r"business development", r"bde?", r"marketing", r"brand", r"fund ?raising", r"advisors?", r"quality analysts?",
    r"territory", r"area", r"insurance", r"hr", r"human resources?", r"analysts?", r"research", r"financial", r"trainee", r"risk", r"audit\w*", r"treasury", r"trading",
))
OTHER_MINUS = 20

# "on the payroll of X" or "third party payroll" says who pays, not what the work is.
_NOT_WORK = re.compile(
    r"\b(?:on|third party|3rd party|direct|company|client|under|permanent)(?: the| our| company| client)? (?:pay ?rolls?|payrole)\b(?: of)?|"
    r"\bsap (?=data entry)|\bschedule(?:d)? (?:interview|walk ?in)\b")

# "Secretary to Director" is a secretary, not a director.
_ASSISTANT_TO = re.compile(r"\b(assistant|secretary|pa|ea|administrator)\b(?: \w+){0,2} to\b.*$")


def simplify(value: str | None) -> str:
    """Small letters, no emails, phones or punctuation: 'Back-Office/Admin (call 98765 43210)' -> 'back office , admin , call'."""
    text = html.unescape(str(value or "")).lower()
    text = re.sub(r"\S+@\S+|https?://\S+|www\.\S+", " ", text)
    text = re.sub(r"\+?\d[\d\s\-]{8,}\d", " ", text)
    text = text.replace("&", " and ").replace("'s", " ")
    text = re.sub(r"[/|,;:.()\[\]\u2022\n]+", " , ", text)  # these end a phrase: "Executive/Assistant Manager"
    text = re.sub(r"[^a-z0-9+, ]+", " ", text)                # these do not: "back-office"
    text = re.sub(r"(?:\s*,)+", " ,", re.sub(r"\s+", " ", text)).strip(" ,")
    return re.sub(r"\s+", " ", _NOT_WORK.sub(" ", text)).strip()


# Typical words of work-from-home scam ads. These ads often pretend to be data entry or typing work.
_SCAM = re.compile(r"\b(?:" + "|".join((
    r"registration (?:fees?|charges?|amount)", r"(?:refundable|security) (?:deposit|amount|fees?)(?= (?:of|is|will be|to be paid|rs|inr))",
    r"no work pressure", r"no time bound", r"spend \d (?:to|2) \d hours", r"(?:ad|add|ads) posting", r"copy (?:and )?paste (?:work|jobs?)",
    r"(?:second|extra|unlimited|high) (?:income|earnings?)", r"earn (?:upto |up to |rs |inr )*\d+", r"weekly payouts?",
    r"(?:100 (?:percent )?)?genuine (?:work|jobs?|home based)", r"typing work", r"e ?book (?:project|typing)", r"online promotion",
    r"without investment|no investment|small investment", r"money back guarantee",
)) + r")\b")


_NO = re.compile(r"\b(?:no|not|never|without|don t|do not|does not|dont|free of)\b(?: [a-z]+){0,6} ?$")


def looks_like_scam(title: str | None, description: str | None = "") -> bool:
    """True when an ad has the typical words of a work-from-home scam: a fee to pay, or two different phrases.

    "We never ask for registration fees" is a warning by an honest company, so a fee after "no" or "never" is fine.
    """
    text = f"{simplify(title)} , {simplify(description)}"
    phrases = set()
    for hit in _SCAM.finditer(text):
        if re.search(r"registration|deposit|refundable|security", hit.group(0)):
            if not _NO.search(text[max(0, hit.start() - 60):hit.start()]):
                return True
        else:
            phrases.add(hit.group(0))
    return len(phrases) >= 2


@dataclass(frozen=True)
class Match:
    level: str                  # "most" or "part"
    tasks: tuple[str, ...]      # task keys, the main one first
    evidence: tuple[str, ...]   # words from the ad
    points: int


def find_routine_work(title: str | None, description: str | None = "") -> Match | None:
    """Return the routine work found in a job ad, or None."""
    t, d = simplify(title), simplify(description)
    if not t or BLOCKED_TITLE.search(_ASSISTANT_TO.sub(r"\1", t)):
        return None

    title_points = 0
    found: dict[str, int] = {}       # task -> points, to find the main task
    evidence: list[str] = []

    for task in TASKS:
        hit = task.core_re.search(t)
        points = CORE
        if hit is None:
            hit, points = task.mixed_re.search(t), MIXED
        if hit is None:
            hit, points = task.hint_re.search(t), HINT
        if hit is not None:
            title_points = max(title_points, points)
            found[task.key] = found.get(task.key, 0) + points
            _add(evidence, hit.group(0))

    in_text: list[tuple[str, str]] = []  # (task, words from the ad text)
    for task in TASKS:
        for pattern in task.text_res:
            hit = pattern.search(d)
            if hit is not None:
                found[task.key] = found.get(task.key, 0) + PER_PHRASE
                in_text.append((task.key, hit.group(0)))
    phrases = len(in_text)

    if phrases < {0: TEXT_ONLY_MIN, HINT: 2}.get(title_points, 0):
        return None
    total = title_points + min(phrases * PER_PHRASE, MAX_TEXT)
    if LEADING_TITLE.search(t):
        total -= LEADING_MINUS
    if title_points <= HINT and OTHER_TITLE.search(t):
        total -= OTHER_MINUS
    if total < PART_FROM:
        return None

    # The main work is routine only if the title says so; the ad text alone gives "part" at most.
    level = MOST if title_points >= CORE and total >= MOST_FROM else PART
    # A task named only once in a long ad is weak: keep tasks from the title, or named at least twice.
    strong = [k for k, p in found.items() if p >= 2 * PER_PHRASE] or list(found)
    tasks = sorted(strong, key=lambda k: -found[k])[:3]
    for key, words in sorted(in_text, key=lambda x: tasks.index(x[0]) if x[0] in tasks else 9):
        _add(evidence, words)
    return Match(level, tuple(tasks), tuple(_readable(e) for e in evidence[:5]), total)


_SPELLING = {"ms": "MS", "excel": "Excel", "tally": "Tally", "linkedin": "LinkedIn", "whatsapp": "WhatsApp"}
_SHORT = {"mis", "kyc", "vkyc", "gst", "tds", "vat", "bpo", "crm", "sku", "grn", "epabx", "csr", "cce", "ar", "ap", "pa", "ea",
          "r2r", "rtr", "p2p", "ptp", "o2c", "otc", "uk", "us", "po", "bgv", "wpm"}


def _readable(words: str) -> str:
    """'mis reports' -> 'MIS reports', 'tally' -> 'Tally'."""
    return " ".join(w.upper() if w in _SHORT else _SPELLING.get(w, w) for w in words.split())


def _add(evidence: list[str], words: str) -> None:
    words = words.strip()
    if words and not any(words in e or e in words for e in evidence):
        evidence.append(words)
