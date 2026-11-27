"""A short guided demo: three conversations with the same shopper's memory."""
from __future__ import annotations

RETURN_PROMPT = "I'm back from coffee. Which car insurance should I go with?"

GUIDE = [
    {
        "id": "first-visit",
        "persona": "maya",
        "title": "Car insurance, first visit",
        "chapter": "share",
        "button_label": "Begin Maya’s chat",
        "conversation_label": "Car insurance",
        "conversation_context": "First visit · Maya shares her details",
        "action": "chat",
        "new_conversation": True,
        "memory": True,
        "prompt": (
            "Hi, I've just moved to Paddington in Brisbane and I need car insurance for my 2021 Mazda CX-5. "
            "I want comprehensive cover with a $750 excess, roadside assistance is a must, and I'd like to stay "
            "under $110 a month. Please email me rather than call."
        ),
        "say": "Maya shares her details. Watch what the assistant saves.",
        "watch": "Check the memory tool rows for the details saved about Maya.",
    },
    {
        "id": "return",
        "persona": "maya",
        "title": "Back from coffee, new chat",
        "chapter": "return",
        "requires": "first-visit",
        "button_label": "After coffee: new chat",
        "conversation_label": "Back from coffee",
        "conversation_context": "Car insurance · A fresh conversation with the same shopper",
        "action": "chat",
        "new_conversation": True,
        "memory": True,
        "prompt": RETURN_PROMPT,
        "say": "Maya returns after coffee. A new chat, with memory on.",
        "watch": "This chat starts with no earlier messages. Check which saved details the assistant recalls.",
    },
    {
        "id": "second-product",
        "persona": "maya",
        "title": "Later, home insurance",
        "chapter": "home",
        "requires": "return",
        "button_label": "Later: home insurance",
        "conversation_label": "Home insurance, a later visit",
        "conversation_context": "Another fresh conversation · Same Maya, a different comparison",
        "action": "chat",
        "new_conversation": True,
        "memory": True,
        "prompt": "Hi again. This time I need home and contents insurance for my place. Can you help?",
        "say": "Maya returns for home cover. The assistant can reuse any saved location and contact preference.",
        "watch": "Look for her saved location in recall. The assistant can ask for home-cover details she has not shared yet.",
    },
]
