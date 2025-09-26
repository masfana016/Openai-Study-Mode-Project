from sqlmodel import Session, select
from database import Vocabulary, create_tables, ReviewedWords, DailyScore
from datetime import date
from agents import function_tool
import random
import json

engine = create_tables()
# 
# =========== VERBAL TOOLS ======================
@function_tool
def search_vocabulary(query: str) -> str:
    """Searches for vocabulary entries matching the query in the word (case-insensitive). If query is empty, returns all.

    Args:
        query: The search query.

    Returns:
        Matching entries or 'No results found.'
    """
    try:
        with Session(engine) as session:
            if query:
                statement = select(Vocabulary).where(Vocabulary.word.ilike(f"%{query}%"))
            else:
                statement = select(Vocabulary)
            results = session.exec(statement).all()
            if not results:
                return "No results found."
            output = ""
            for v in results:
                output += f"Word: {v.word}\nMeaning: {v.meaning}\nSynonyms: {v.synonyms}\nAntonyms: {v.antonyms}\nExamples: {v.examples}\n\n"
            return output
    except Exception as e:
        return f"Failed to search vocabulary: {str(e)}"


@function_tool
def get_random_vocabulary() -> str:
    """Gets a random vocabulary entry from the database as a JSON string."""
    try:
        with Session(engine) as session:
            results = session.exec(select(Vocabulary)).all()
            if not results:
                return "No vocabulary found."
            v = random.choice(results)
            data = {
                "word": v.word,
                "meaning": v.meaning,
                "synonyms": v.synonyms,
                "antonyms": v.antonyms,
                "examples": v.examples
            }
            return json.dumps(data)
    except Exception as e:
        return f"Failed to get random vocabulary: {str(e)}"

# =========== VERBAL PRACTICE TOOL ======================
@function_tool
def get_random_word() -> str:
    """Gets a random unreviewed word from the vocabulary database for today."""
    try:
        today = date.today()
        with Session(engine) as session:
            reviewed_today = session.exec(select(ReviewedWords.word).where(ReviewedWords.review_date == today)).all()
            reviewed_words = [r for r in reviewed_today]
            statement = select(Vocabulary).where(Vocabulary.word.not_in(reviewed_words))
            results = session.exec(statement).all()
            if not results:
                return "No unreviewed vocabulary found for today."
            v = random.choice(results)
            return v.word
    except Exception as e:
        return f"Failed to get random word: {str(e)}"

@function_tool
def generate_practice_question(word: str) -> str:
    """Generates a practice question (analogy or sentence completion) for a given word from the database and returns JSON with details."""
    try:
        with Session(engine) as session:
            result = session.exec(select(Vocabulary).where(Vocabulary.word == word)).first()
            if not result:
                return f"Word '{word}' not found in the database. Please try another word or request a random question."
            
            # Get synonyms and antonyms for the word
            synonyms = result.synonyms.split(', ') if result.synonyms else ["similar"]
            antonyms = result.antonyms.split(', ') if result.antonyms else ["opposite"]
            synonym = random.choice(synonyms)
            antonym = random.choice(antonyms) if antonyms else "opposite"

            # Get distractors from other words in the database
            other_words = session.exec(select(Vocabulary).where(Vocabulary.word != word)).all()
            distractor_words = [w for w in other_words if w.word not in [word, synonym, antonym]]
            random.shuffle(distractor_words)
            distractors = [w.synonyms.split(', ')[0] if w.synonyms else w.word for w in distractor_words[:2]]

            question_type = random.choice(["analogy", "sentence_completion"])
            if question_type == "analogy":
                # Analogy: word : synonym :: big : big_synonym
                big_synonyms = ["large", "huge", "enormous", "massive"]  # Minimal controlled list for analogy structure
                big_synonym = random.choice(big_synonyms)
                options = [big_synonym] + [w for w in big_synonyms if w != big_synonym][:2] + [antonym]
                random.shuffle(options)
                correct_index = options.index(big_synonym) + 1
                question = f"Analogy: {result.word} : {synonym} :: big : ?"
            else:
                # Sentence Completion: Use synonym as correct answer
                options = [synonym, antonym] + distractors
                if len(options) < 4:
                    options += ["unrelated"] * (4 - len(options))  # Fallback for insufficient distractors
                random.shuffle(options)
                correct_index = options.index(synonym) + 1
                question = f"Sentence Completion: The {result.word} nature of the speech left the audience uncertain about the speaker’s true intentions."

            data = {
                "word": result.word,
                "question_type": question_type,
                "question": question,
                "options": options[:4],
                "correct_index": correct_index,
                "meaning": result.meaning,
                "synonyms": result.synonyms,
                "antonyms": result.antonyms
            }
            return json.dumps(data)
    except Exception as e:
        return f"Failed to generate practice question: {str(e)}"

@function_tool
def mark_word_reviewed(word: str) -> str:
    """Marks a word as reviewed for today in the database."""
    try:
        today = date.today()
        with Session(engine) as session:
            existing = session.exec(select(ReviewedWords).where(ReviewedWords.word == word, ReviewedWords.review_date == today)).first()
            if not existing:
                entry = ReviewedWords(word=word, review_date=today)
                session.add(entry)
                session.commit()
            return "Word marked as reviewed for today."
    except Exception as e:
        return f"Failed to mark word as reviewed: {str(e)}"

@function_tool
def update_score(is_correct: bool) -> str:
    """Updates the daily score based on whether the answer was correct."""
    try:
        today = date.today()
        with Session(engine) as session:
            score = session.exec(select(DailyScore).where(DailyScore.score_date == today)).first()
            if not score:
                score = DailyScore(score_date=today, correct=0, incorrect=0)
                session.add(score)
            if is_correct:
                score.correct += 1
            else:
                score.incorrect += 1
            session.commit()
            return f"Score updated. Today's total score: {score.correct} correct, {score.incorrect} incorrect."
    except Exception as e:
        return f"Failed to update score: {str(e)}"

@function_tool
def get_today_score() -> str:
    """Gets the current daily score."""
    try:
        today = date.today()
        with Session(engine) as session:
            score = session.exec(select(DailyScore).where(DailyScore.score_date == today)).first()
            if not score:
                return "Today's total score: 0 correct, 0 incorrect."
            return f"Today's total score: {score.correct} correct, {score.incorrect} incorrect."
    except Exception as e:
        return f"Failed to get today score: {str(e)}"

# ====================================== MATHS TOOLS =========================================

# Updated QUANT_PROBLEMS with additional ones from PDF topics (adapted for Quantitative Reasoning, but incorporating advanced elements like calculus previews where fitting for GRE Subject Test context; accurate solutions provided)
QUANT_PROBLEMS = [
    {
        "type": "algebra",
        "problem": "If x + y = 10 and x - y = 4, what is the value of x?",
        "solution": "Add the equations: 2x = 14, so x = 7.",
        "options": ["5", "6", "7", "8"],
        "correct_answer": "7"
    },
    {
        "type": "geometry",
        "problem": "In a right triangle with legs 3 and 4, what is the hypotenuse?",
        "solution": "sqrt(3² + 4²) = sqrt(9 + 16) = sqrt(25) = 5.",
        "options": ["5", "6", "7", "8"],
        "correct_answer": "5"
    },
    {
        "type": "data_analysis",
        "problem": "The average of five numbers is 20. If four numbers are 15, 18, 22, and 25, what is the fifth?",
        "solution": "Total = 5 * 20 = 100. Sum of four = 80, so fifth = 20.",
        "options": ["15", "20", "25", "30"],
        "correct_answer": "20"
    },
    {
        "type": "arithmetic",
        "problem": "What is 20% of 150?",
        "solution": "0.2 * 150 = 30.",
        "options": ["20", "25", "30", "35"],
        "correct_answer": "30"
    },
    {
        "type": "algebra",
        "problem": "Solve for y: 2y - 5 = 3y + 1",
        "solution": "Subtract 2y: -5 = y + 1, so y = -6.",
        "options": ["-6", "-5", "5", "6"],
        "correct_answer": "-6"
    },
    {
        "type": "geometry",
        "problem": "The area of a circle with radius 7 is closest to?",
        "solution": "πr² ≈ 3.14 * 49 ≈ 154.",
        "options": ["140", "150", "154", "160"],
        "correct_answer": "154"
    },
    {
        "type": "data_analysis",
        "problem": "In a set {2, 4, 6, 8, 10}, what is the median?",
        "solution": "Sorted: 2,4,6,8,10. Median = 6.",
        "options": ["4", "6", "8", "10"],
        "correct_answer": "6"
    },
    {
        "type": "arithmetic",
        "problem": "If a car travels 60 miles in 1.5 hours, what is its speed?",
        "solution": "60 / 1.5 = 40 mph.",
        "options": ["30", "40", "50", "60"],
        "correct_answer": "40"
    },
    {
        "type": "algebra",
        "problem": "If 5x + 32 = 4 – 2x, what is the value of x?",
        "solution": "7x = -28, x = -4",
        "options": ["-4", "-3", "4", "7", "12"],
        "correct_answer": "-4"
    },
    {
        "type": "algebra",
        "problem": "For each integer n > 1, let A(n) denote the sum of the integers from 1 to n. For example, A(100) = 5,050. What is the value of A(200)?",
        "solution": "A(200) = A(100) + sum from 101 to 200 = 5,050 + 15,050 = 20,100.",
        "options": ["10,100", "15,050", "15,150", "20,100", "21,500"],
        "correct_answer": "20,100"
    },
    {
        "type": "arithmetic",
        "problem": "Which of the following integers CANNOT be expressed as the sum of two prime numbers?",
        "solution": "11 cannot be sum of two primes.",
        "options": ["8", "9", "10", "11", "12"],
        "correct_answer": "11"
    },
    {
        "type": "algebra",
        "problem": "The average high temperature for x days is 70 degrees. The addition of one day with a high temperature of 75 degrees increases the average to 71 degrees. Compare Quantity A: x Quantity B: 5",
        "solution": "x = 4, so Quantity B is greater.",
        "options": ["Quantity A is greater", "Quantity B is greater", "The two quantities are equal", "The relationship cannot be determined"],
        "correct_answer": "Quantity B is greater"
    },
    {
        "type": "algebra",
        "problem": "a and b are integers. a^2 = b^3. Compare Quantity A: a Quantity B: b",
        "solution": "The relationship cannot be determined from the information given.",
        "options": ["Quantity A is greater", "Quantity B is greater", "The two quantities are equal", "The relationship cannot be determined"],
        "correct_answer": "The relationship cannot be determined"
    },
    {
        "type": "algebra",
        "problem": "A certain pet store sells only dogs and cats. In March, the store sold twice as many dogs as cats. In April, the store sold twice the number of dogs that it sold in March, and three times the number of cats that it sold in March. If the total number of pets the store sold in March and April combined was 500, how many dogs did the store sell in March?",
        "solution": "Let cats March = c, dogs = 2c. April dogs = 4c, cats = 3c. Total 2c + c + 4c + 3c = 10c = 500, c=50, dogs March=100.",
        "options": ["80", "100", "120", "160", "180"],
        "correct_answer": "100"
    },
    # Added from PDF topics (calculus, algebra, additional; with accurate solutions)
    {
        "type": "calculus",
        "problem": "What is the derivative of f(x) = x^2 + 3x - 5?",
        "solution": "f'(x) = 2x + 3.",
        "options": ["2x + 3", "x^2 + 3", "2x - 5", "3x - 5"],
        "correct_answer": "2x + 3"
    },
    {
        "type": "algebra",
        "problem": "Solve the system: x + 2y = 5, 3x - y = 4.",
        "solution": "From first, x = 5 - 2y. Plug into second: 3(5 - 2y) - y = 4, 15 - 6y - y = 4, 15 - 7y = 4, -7y = -11, y = 11/7, x = 5 - 22/7 = 13/7.",
        "options": ["x=13/7, y=11/7", "x=2, y=1", "x=3, y=1", "x=1, y=2"],
        "correct_answer": "x=13/7, y=11/7"
    },
    {
        "type": "real_analysis",
        "problem": "Does the series sum (1/n^2) from n=1 to infinity converge?",
        "solution": "Yes, it's a p-series with p=2 >1, converges to π^2/6.",
        "options": ["Yes", "No"],
        "correct_answer": "Yes"
    },
    {
        "type": "linear_algebra",
        "problem": "What is the determinant of matrix [[1,2],[3,4]]?",
        "solution": "1*4 - 2*3 = 4 - 6 = -2.",
        "options": ["-2", "2", "4", "6"],
        "correct_answer": "-2"
    },
    {
        "type": "discrete_math",
        "problem": "How many subsets does a set with 3 elements have?",
        "solution": "2^3 = 8, including empty and full set.",
        "options": ["3", "6", "8", "9"],
        "correct_answer": "8"
    },
    {
        "type": "number_theory",
        "problem": "What is gcd(24, 36)?",
        "solution": "12.",
        "options": ["6", "8", "12", "24"],
        "correct_answer": "12"
    }
]

@function_tool
def get_random_quant_problem() -> str:
    """Gets a random GRE Quantitative problem as JSON."""
    try:
        p = random.choice(QUANT_PROBLEMS)
        return json.dumps({
            "type": p["type"],
            "problem": p["problem"],
            "options": p["options"],
            "solution": p["solution"],
            "correct_answer": p["correct_answer"]
        })
    except Exception as e:
        return f"Failed: {str(e)}"

@function_tool
def check_answer(problem_type: str, user_answer: str) -> str:
    """Checks the user's answer against the solution. Returns feedback."""
    try:
        for p in QUANT_PROBLEMS:
            if p["type"] == problem_type:
                correct = p["correct_answer"]
                if user_answer.strip().lower() == correct.lower():
                    return f"Correct! Solution: {p['solution']}. Great job!"
                else:
                    return f"Incorrect. The correct answer is {correct}. Solution: {p['solution']}. Try again!"
        return "Problem not found. Please provide the problem first."
    except Exception as e:
        return f"Failed to check answer: {str(e)}"

# ============================================= Essay Tools ============================
# Categorized Issue prompts by difficulty level (updated for 2025, based on ETS pool)
BASIC_ISSUE_PROMPTS = [
    "The best way to teach is to praise positive actions and ignore negative ones.",
    "Governments should offer college and university education free of charge to all students.",
    "Teachers' salaries should be based on their students' academic performance.",
    "College students should base their choice of a field of study on the availability of jobs in that field.",
    "Society should make efforts to save endangered species only if the potential extinction of those species is the result of human activities."
]

INTERMEDIATE_ISSUE_PROMPTS = [
    "The luxuries and conveniences of contemporary life prevent people from developing into truly strong and independent individuals.",
    "In any situation, progress requires discussion among people who have contrasting points of view.",
    "Educational institutions should dissuade students from pursuing fields of study in which they are unlikely to succeed.",
    "Society should identify those children who have special talents and provide training for them at an early age to develop their talents.",
    "It is primarily through our identification with social groups that we define ourselves."
]

ADVANCED_ISSUE_PROMPTS = [
    "Governments should place few, if any, restrictions on scientific research and development.",
    "In any field of inquiry, the beginner is more likely than the expert to make important contributions.",
    "The surest indicator of a great nation is represented not by the achievements of its rulers, artists, or scientists, but by the general welfare of its people.",
    "As we acquire more knowledge, things do not become more comprehensible, but more complex and mysterious.",
    "Governments should not fund any scientific research whose consequences are unclear."
]

@function_tool
def get_random_issue_prompt(level: str = "intermediate") -> str:
    """Gets a random GRE Issue prompt as JSON based on the specified level: 'basic', 'intermediate', or 'advanced'."""
    try:
        if level.lower() == "basic":
            p = random.choice(BASIC_ISSUE_PROMPTS)
        elif level.lower() == "advanced":
            p = random.choice(ADVANCED_ISSUE_PROMPTS)
        else:
            p = random.choice(INTERMEDIATE_ISSUE_PROMPTS)
        return json.dumps({"prompt": p})
    except Exception as e:
        return f"Failed: {str(e)}"



