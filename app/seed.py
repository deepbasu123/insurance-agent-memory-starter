"""Seeded conversation history for Liam Nguyen, the 'returning shopper' persona.

These are synthetic transcripts written straight into the session store. No
memory tools were involved in them. The memory pipeline is what turns them into
long-term memory, which is the point of this persona: backfilling memory from
conversations a business already has.

Session timestamps in the store are the time of seeding. `simulated_date` is a
label that shows when each conversation would have happened in the story.
"""
from __future__ import annotations

SEED_VERSION = "2026-11-20.4"

LIAM_HISTORY = [
    {
        "id": "liam-01-car-first-look",
        "title": "Car insurance for the Corolla",
        "simulated_date": "12 March 2026",
        "turns": [
            ("user", "Hi, I'm looking at car insurance for the first time in a while. I live in Newtown in Sydney and "
                     "drive a 2019 Toyota Corolla. I only want third party property cover, I don't need anything fancy."),
            ("assistant", "Thanks Liam. Third party property covers damage you cause to other people's property but not "
                          "your own car. Do you have a preferred way to pay, and how would you like to be contacted?"),
            ("user", "I'd rather pay annually in one go. And text me, please don't ring. I never pick up unknown numbers."),
            ("assistant", "Understood: annual payment, and contact by SMS only, no phone calls. I can put together third "
                          "party property options for New South Wales whenever you're ready."),
        ],
    },
    {
        "id": "liam-02-excess",
        "title": "Question about excess",
        "simulated_date": "2 April 2026",
        "turns": [
            ("user", "Quick one. If I pick a higher excess does the premium come down much?"),
            ("assistant", "Generally yes. A higher basic excess usually lowers the premium, because you carry more of "
                          "the cost of a claim yourself. Common tiers are $500, $750, $1,000 and $1,500."),
            ("user", "Ok. I'm comfortable with a $1,000 excess then. I've not made a claim in ten years so I'd rather "
                     "keep the premium down."),
            ("assistant", "Noted. A $1,000 excess suits a careful driver with a long claim-free record. I'll use that "
                          "tier when comparing for you."),
        ],
    },
    {
        "id": "liam-03-health",
        "title": "Health cover, extras only",
        "simulated_date": "19 May 2026",
        "turns": [
            ("user", "Different topic. Do you compare health insurance too? I'm 34 and I only want extras "
                     "cover for dental and optical. I'm not interested in hospital cover right now."),
            ("assistant", "Yes. For an extras-only policy the main things to compare are the annual limits for dental "
                          "and optical and the waiting periods. Would you like me to keep to extras-only results?"),
            ("user", "Yes, extras only. And only show me the top three. Long lists do my head in."),
            ("assistant", "Got it: extras only, dental and optical, and I'll show no more than three options at a time."),
        ],
    },
    {
        "id": "liam-04-move-and-tesla",
        "title": "Moved to Brisbane, new car",
        "simulated_date": "8 July 2026",
        "turns": [
            ("user", "Big update. I've moved up to Brisbane, I'm in New Farm now, postcode 4005. And I sold the Corolla. "
                     "I've bought a 2024 Tesla Model Y."),
            ("assistant", "Congratulations on the move and the new car. Queensland pricing and providers differ from New "
                          "South Wales, so your earlier results no longer apply. What level of cover do you want for the Tesla?"),
            ("user", "Comprehensive this time, it's a much more expensive car. I want agreed value, and it has to cover "
                     "the battery and the charging cable. Keep the $1,000 excess."),
            ("assistant", "Understood. Comprehensive cover in Queensland with agreed value and EV battery and charging "
                          "equipment cover, at a $1,000 excess."),
        ],
    },
    {
        "id": "liam-05-contact-change",
        "title": "Change of contact preference",
        "simulated_date": "21 August 2026",
        "turns": [
            ("user", "Can you stop the texts? I've changed my number. Email only from now on: liam.nguyen@example.com."),
            ("assistant", "Done from my side: email only at liam.nguyen@example.com, no SMS and no phone calls."),
            ("user", "Thanks. And please don't try to upsell me on add-ons. Just answer what I ask."),
            ("assistant", "Fair enough. I'll stick to what you ask for and leave out add-on suggestions."),
        ],
    },
    {
        "id": "liam-06-energy",
        "title": "Energy plan with solar",
        "simulated_date": "15 September 2026",
        "turns": [
            ("user", "We've had a 6.6 kW solar system put on the roof at New Farm. I'd like an energy plan with a decent "
                     "feed-in tariff, and 100 per cent GreenPower if it isn't silly money."),
            ("assistant", "Good to know, thanks. Do you own the property?"),
            ("user", "Yes, it's a two-bedroom apartment I own with my partner Chloe. No fixed contracts please, I want "
                     "to be able to switch."),
            ("assistant", "Understood: owner-occupied two-bedroom apartment in New Farm with 6.6 kW solar, a preference "
                          "for 100 per cent GreenPower, and no lock-in contract."),
        ],
    },
    {
        "id": "liam-07-renewal",
        "title": "Adding a driver before renewal",
        "simulated_date": "30 October 2026",
        "turns": [
            ("user", "My car insurance renews on 14 December. Chloe drives the Tesla too now, so she needs to be a "
                     "listed driver on whatever I pick. She's 33 with a clean record."),
            ("assistant", "Thanks. I'll include Chloe as a listed driver when I compare, and I'll keep 14 December in "
                          "mind as your renewal date."),
            ("user", "Also I park in a secure basement garage overnight, in case that matters for the price."),
            ("assistant", "It can. Secure overnight parking is something insurers ask about, so I'll note the basement garage."),
        ],
    },
]


def session_items(conversation: dict) -> list[dict]:
    """Session items for one conversation. The first message carries the date of the conversation,
    the way a chat transcript export does, so the pipeline dates facts correctly."""
    items = []
    for n, (role, content) in enumerate(conversation["turns"]):
        if n == 0:
            content = f"[{conversation['simulated_date']}] {content}"
        items.append({"type": "message", "role": role, "content": content})
    return items
