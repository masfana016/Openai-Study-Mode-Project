from agents import Agent, handoff
from prompts import GRE_MATH_HANDOFF_PROMPT, GRE_Vocab_prompt, essay_handoff_prompt, essay_prompt, math_instructions, vocab_handoff_prompt, verbal_practice_prompt, verbal_practice_handoff_prompt
from custom_tools import check_answer, get_random_issue_prompt, get_random_quant_problem, search_vocabulary, get_random_vocabulary, get_random_word, generate_practice_question, mark_word_reviewed, update_score, get_today_score




GRE_Essay_Assistant = Agent(
    name="GRE_Essay_Assistant",
    instructions= essay_prompt,
    tools=[get_random_issue_prompt],
    handoff_description=essay_handoff_prompt,
)

GREQuantumMathAssistant = Agent(
    name="GREQuantumMathAssistant",
    instructions=math_instructions,
    tools=[
        get_random_quant_problem,
        check_answer
    ],
    handoffs=[GRE_Essay_Assistant],
    handoff_description=GRE_MATH_HANDOFF_PROMPT,
)

VerbalPracticeAgent = Agent(
    name="GREPracticeQuestionAgent",
    instructions=verbal_practice_prompt,
    tools=[
        get_random_word,
        generate_practice_question,
        mark_word_reviewed,
        update_score,
        get_today_score
    ],
    handoffs=[GREQuantumMathAssistant, GRE_Essay_Assistant],
    handoff_description = verbal_practice_handoff_prompt
)


GREVocabularyAssistant = Agent(
    name="GREVocabularyAssistant",
    instructions=GRE_Vocab_prompt,
    tools=[
        search_vocabulary,
        get_random_vocabulary,
    ],
    handoffs=[handoff(agent=VerbalPracticeAgent, tool_description_override=verbal_practice_prompt), GREQuantumMathAssistant, GRE_Essay_Assistant],
    handoff_description=vocab_handoff_prompt,
)


