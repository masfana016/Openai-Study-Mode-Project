from agents import Agent, handoff
from prompts import GRE_MATH_HANDOFF_PROMPT, math_instructions
from custom_tools import check_answer, get_random_quant_problem
from main import GRE_agent

GREQuantumMathAssistant = Agent(
    name="GREQuantumMathAssistant",
    instructions=math_instructions,
    tools=[
        get_random_quant_problem,
        check_answer
    ],
    handoffs = [GRE_agent],
    handoff_description=GRE_MATH_HANDOFF_PROMPT,
)