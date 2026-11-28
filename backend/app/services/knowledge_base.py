"""Curated technology learning topics, verified resources, and practice quizzes (SRS Sections 9.6, 12.2)."""

from typing import Any, Dict, List


LEARNING_TOPICS: List[Dict[str, Any]] = [
    {
        "id": "computer-fundamentals",
        "title": "Computer Fundamentals",
        "title_am": "የኮምፒውተር መሰረታዊ ነገሮች",
        "category": "Core Literacy",
        "description": "Understand hardware, software, operating systems, files, and everyday computing.",
        "description_am": "ሃርድዌርን፣ ሶፍትዌርን፣ ኦፕሬቲንግ ሲስተምን እና መሰረታዊ የኮምፒውተር አጠቃቀምን ይረዱ።",
        "sample_question": "What is the difference between hardware and software?",
        "sample_question_am": "በሃርድዌር እና በሶፍትዌር መካከል ያለው ልዩነት ምንድን ነው?",
        "resources": [
            {
                "title": "Ubuntu Desktop Guide",
                "source_url": "https://help.ubuntu.com/",
                "verified": True,
            }
        ],
    },
    {
        "id": "internet-networking",
        "title": "Internet & Networking",
        "title_am": "ኢንተርኔት እና ኔትወርኪንግ",
        "category": "Networking",
        "description": "Learn how IP addresses, DNS, routers, Wi-Fi, and HTTPS connect the world.",
        "description_am": "IP address፣ DNS፣ ራውተር፣ Wi-Fi እና HTTPS እንዴት እንደሚሰሩ ይማሩ።",
        "sample_question": "What is an IP address and how does it work?",
        "sample_question_am": "IP address ምንድን ነው እና እንዴት ይሰራል?",
        "resources": [
            {
                "title": "Cisco Networking Basics",
                "source_url": "https://www.netacad.com/",
                "verified": True,
            },
            {
                "title": "MDN: How the Internet Works",
                "source_url": "https://developer.mozilla.org/en-US/docs/Learn/Common_questions/Web_mechanics/How_does_the_Internet_work",
                "verified": True,
            },
        ],
    },
    {
        "id": "cybersecurity-awareness",
        "title": "Cybersecurity Awareness",
        "title_am": "የሳይበር ደህንነት ግንዛቤ",
        "category": "Security",
        "description": "Protect accounts with strong passwords, 2FA, firewalls, and phishing awareness.",
        "description_am": "ጠንካራ የይለፍ ቃል፣ 2FA፣ firewall እና የphishing ጥበቃን ይማሩ።",
        "sample_question": "What is a firewall and why do I need one?",
        "sample_question_am": "Firewall ምንድን ነው እና ለምን ያስፈልገናል?",
        "resources": [
            {
                "title": "OWASP Educational Resources",
                "source_url": "https://owasp.org/",
                "verified": True,
            }
        ],
    },
    {
        "id": "programming-fundamentals",
        "title": "Programming Fundamentals",
        "title_am": "የፕሮግራሚንግ መሰረታዊ ነገሮች",
        "category": "Software Development",
        "description": "Start coding with variables, loops, functions, and problem-solving in Python.",
        "description_am": "በPython variables፣ loops እና functions በቀላሉ ይማሩ።",
        "sample_question": "What is a variable in programming?",
        "sample_question_am": "በፕሮግራሚንግ ውስጥ variable ምንድን ነው?",
        "resources": [
            {
                "title": "Official Python Tutorial",
                "source_url": "https://docs.python.org/3/tutorial/",
                "verified": True,
            }
        ],
    },
    {
        "id": "databases",
        "title": "Databases & Data",
        "title_am": "ዳታቤዝ እና መረጃ",
        "category": "Data",
        "description": "Understand tables, SQL queries, primary keys, and how apps store data safely.",
        "description_am": "Tables፣ SQL እና መረጃ እንዴት በደህንነት እንደሚቀመጥ ይረዱ።",
        "sample_question": "What is a database and why do apps use SQL?",
        "sample_question_am": "Database ምንድን ነው እና አፕሊኬሽኖች ለምን SQL ይጠቀማሉ?",
        "resources": [
            {
                "title": "PostgreSQL Documentation",
                "source_url": "https://www.postgresql.org/docs/",
                "verified": True,
            }
        ],
    },
    {
        "id": "web-development",
        "title": "Web Development",
        "title_am": "የድር ልማት (Web Development)",
        "category": "Software Development",
        "description": "Learn how HTML, CSS, JavaScript, and APIs work together to build websites.",
        "description_am": "HTML፣ CSS፣ JavaScript እና APIs ድረ-ገጾችን እንዴት እንደሚገነቡ ይማሩ።",
        "sample_question": "What is an API in simple terms?",
        "sample_question_am": "API በቀላል አነጋገር ምንድን ነው?",
        "resources": [
            {
                "title": "MDN Web Docs",
                "source_url": "https://developer.mozilla.org/",
                "verified": True,
            }
        ],
    },
]


QUIZZES: List[Dict[str, Any]] = [
    {
        "id": "quiz-ip-address",
        "topic_id": "internet-networking",
        "question": "What is the main purpose of an IP address on a network?",
        "question_am": "በኔትወርክ ላይ የIP address ዋና አላማ ምንድን ነው?",
        "options": [
            "To identify a device and route data to the right destination",
            "To increase the screen brightness of a monitor",
            "To permanently delete files from a hard drive",
            "To charge a smartphone battery faster",
        ],
        "correct_answer": "To identify a device and route data to the right destination",
        "explanation": "An IP address works like a postal address so routers know which device should receive each piece of data.",
    },
    {
        "id": "quiz-firewall",
        "topic_id": "cybersecurity-awareness",
        "question": "Which security tool monitors and controls incoming and outgoing network traffic?",
        "question_am": "ወደ ኔትወርክ የሚገባውንና የሚወጣውን ትራፊክ የሚቆጣጠረው የደህንነት መሳሪያ የቱ ነው?",
        "options": ["Firewall", "Spreadsheet", "Compiler", "Screen saver"],
        "correct_answer": "Firewall",
        "explanation": "A firewall acts like a security guard at a building entrance, checking traffic against security rules.",
    },
    {
        "id": "quiz-variable",
        "topic_id": "programming-fundamentals",
        "question": "In programming, what is a variable?",
        "question_am": "በፕሮግራሚንግ ውስጥ variable ምንድን ነው?",
        "options": [
            "A named container used to store a value in memory",
            "A physical cable connecting the keyboard",
            "A type of computer virus",
            "A browser bookmark",
        ],
        "correct_answer": "A named container used to store a value in memory",
        "explanation": "A variable stores data (like a name or score) under a label so your program can use and update it.",
    },
]


def get_topics(extra_resources: List[Dict[str, Any]] | None = None) -> List[Dict[str, Any]]:
    """Return curated topics, optionally merging admin-managed resources."""
    extras_by_topic: Dict[str, List[Dict[str, Any]]] = {}
    for resource in extra_resources or []:
        extras_by_topic.setdefault(resource["topic_id"], []).append(
            {
                "title": resource["title"],
                "source_url": resource["source_url"],
                "verified": resource.get("verified", True),
            }
        )

    topics: List[Dict[str, Any]] = []
    for topic in LEARNING_TOPICS:
        merged = dict(topic)
        base_resources = list(topic.get("resources", []))
        seen_urls = {r["source_url"] for r in base_resources}
        for extra in extras_by_topic.get(topic["id"], []):
            if extra["source_url"] not in seen_urls:
                base_resources.append(extra)
                seen_urls.add(extra["source_url"])
        merged["resources"] = base_resources
        topics.append(merged)
    return topics


def get_quizzes() -> List[Dict[str, Any]]:
    return [{k: v for k, v in q.items() if k != "correct_answer"} for q in QUIZZES]


def evaluate_quiz_attempt(quiz_id: str, submitted_answer: str) -> Dict[str, Any] | None:
    for quiz in QUIZZES:
        if quiz["id"] == quiz_id:
            is_correct = submitted_answer.strip() == quiz["correct_answer"]
            return {
                "quiz_id": quiz_id,
                "correct": is_correct,
                "score": 100 if is_correct else 0,
                "correct_answer": quiz["correct_answer"],
                "explanation": quiz["explanation"],
            }
    return None

