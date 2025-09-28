"use client";

import { useEffect, useRef, useState } from "react";
import Typewriter from "typewriter-effect";
import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import { FlashcardArray } from "react-quizlet-flashcard";
import "react-quizlet-flashcard/dist/index.css";
import { Mic, MicOff, Send } from "lucide-react";

interface FlashcardData {
  word: string;
  meaning: string;
  synonyms: string[];
  example: string;
}

interface Message {
  type: "user" | "bot";
  text: string | FlashcardData[];
  id: string;
  isStreaming: boolean;
}

const ChatPage = () => {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  // Speech recognition setup
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = "en-US";

        recognition.onresult = (event: SpeechRecognitionEvent) => {
          setInput(event.results[0][0].transcript);
          setIsListening(false);
        };

        recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
          console.error("Speech recognition error:", event.error);
          setIsListening(false);
          setMessages((prev) => [
            ...prev,
            {
              id: Date.now().toString(),
              type: "bot",
              text: `Speech recognition error: ${event.error}`,
              isStreaming: false,
            },
          ]);
        };

        recognition.onend = () => setIsListening(false);
        recognitionRef.current = recognition;
      }
    }
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop =
        chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  const handleVoiceInput = () => {
    const recognition = recognitionRef.current;
    if (!recognition) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          type: "bot",
          text: "Speech recognition is not supported in this browser.",
          isStreaming: false,
        },
      ]);
      return;
    }

    if (isListening) {
      recognition.stop();
    } else {
      setIsListening(true);
      recognition.start();
    }
  };

  const MarkdownRenderer = ({ content }: { content: string }) => (
    <ReactMarkdown
      rehypePlugins={[rehypeRaw]}
      components={{
        h1: ({ children }) => (
          <h1 className="text-2xl font-bold text-gray-800 mb-3">{children}</h1>
        ),
        h2: ({ children }) => (
          <h2 className="text-xl font-semibold text-gray-700 mb-2">
            {children}
          </h2>
        ),
        p: ({ children }) => (
          <p className="text-gray-700 mb-2 leading-relaxed">{children}</p>
        ),
        ul: ({ children }) => (
          <ul className="list-disc list-inside mb-2 ml-4 text-gray-700">
            {children}
          </ul>
        ),
        ol: ({ children }) => (
          <ol className="list-decimal list-inside mb-2 ml-4 text-gray-700">
            {children}
          </ol>
        ),
        li: ({ children }) => <li className="mb-1">{children}</li>,
        strong: ({ children }) => (
          <strong className="font-semibold text-gray-800">{children}</strong>
        ),
        code: ({ children }) => (
          <code className="bg-gray-100 px-2 py-1 rounded text-sm font-mono">
            {children}
          </code>
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  );

  // Safe flashcard rendering
  const renderFlashcards = (flashcards: FlashcardData[]) => {
    if (!flashcards || flashcards.length === 0) {
      return <p className="text-gray-600 italic">No flashcards available.</p>;
    }

    return (
      <div className="space-y-4 flex justify-center">
        <div
          style={{
            transform: "scale(0.8)",
            transformOrigin: "center",
            width: "100%",
            maxWidth: "250px",
          }}
        >
          <FlashcardArray
            deck={flashcards.map((item, index) => ({
              id: index + 1,
              front: {
                html: (
                  <div className="flex flex-col justify-center items-center h-full w-full p-4 rounded-xl bg-gradient-to-br from-yellow-600 to-yellow-200 text-black font-bold shadow-lg">
                    <span className="text-4xl mb-2">{item.word}</span>
                    <div className="text-lg opacity-90">
                      <span className="font-semibold">Synonyms:</span>{" "}
                      {item.synonyms?.join(", ") || "None"}
                    </div>
                  </div>
                ),
              },
              back: {
                html: (
                  <div className="flex flex-col justify-center items-center h-full w-full p-4 rounded-xl bg-white text-gray-900 shadow-lg">
                    <div className="text-2xl font-semibold mb-3 text-center">
                      {item.meaning}
                    </div>
                    <div className="italic text-base text-gray-800 text-center">
                      <span className="font-semibold">Example:</span>{" "}
                      {item.example}
                    </div>
                  </div>
                ),
              },
            }))}
          />
        </div>
        <div className="text-center mt-4">
          <p className="text-sm text-gray-800">Swipe or click to flip cards</p>
        </div>
      </div>
    );
  };

  const handleFlashcardCommand = (command: string) => {
    setInput(command);
    // Auto-submit the command
    setTimeout(() => {
      const form = document.querySelector('form');
      if (form) {
        form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      }
    }, 100);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!input.trim()) return;

    const userMessageId = Date.now().toString();
    const userMessage: Message = {
      id: userMessageId,
      type: "user",
      text: input,
      isStreaming: false,
    };
    setMessages((prev) => [...prev, userMessage]);

    const botMessageId = (Date.now() + 1).toString();
    const placeholderMessage: Message = {
      id: botMessageId,
      type: "bot",
      text: "",
      isStreaming: true,
    };
    setMessages((prev) => [...prev, placeholderMessage]);

    setLoading(true);
    const currentInput = input;
    setInput("");

    try {
      // Fixed URL - remove the conversation_id from the path
      const response = await fetch(`http://127.0.0.1:8001/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: currentInput,
          conversation_id: conversationId, // Send in body, not URL
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      let fullResponse: string | FlashcardData[] = "";
      let receivedConversationId = false;
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (reader) {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value);
            const lines = chunk.split("\n").filter((line) => line.trim());

            for (const line of lines) {
              try {
                const event = JSON.parse(line);

                // Handle conversation_id (first message from backend)
                if (event.conversation_id && !receivedConversationId) {
                  setConversationId(event.conversation_id);
                  receivedConversationId = true;
                  console.log("Received conversation ID:", event.conversation_id);
                  continue;
                }

                // Handle text deltas
                if (event.type === "text_delta" && event.delta !== undefined) {
                  if (Array.isArray(event.delta)) {
                    // Handle flashcard data
                    fullResponse = event.delta;
                  } else {
                    // Handle regular text
                    fullResponse =
                      typeof fullResponse === "string"
                        ? fullResponse + event.delta
                        : event.delta;
                  }

                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === botMessageId
                        ? { ...msg, text: fullResponse, isStreaming: true }
                        : msg
                    )
                  );
                } 
                // Handle content completion
                else if (event.type === "content_done") {
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === botMessageId
                        ? { ...msg, text: fullResponse, isStreaming: false }
                        : msg
                    )
                  );
                }
                // Handle other event types for debugging
                else if (event.type) {
                  console.log("Received event:", event.type, event);
                }
              } catch (parseError) {
                console.warn("Failed to parse stream line:", line, parseError);
              }
            }
          }
        } finally {
          reader.releaseLock();
        }
      }
    } catch (err) {
      console.error("Error:", err);
      setMessages((prev) => [
        ...prev.filter((msg) => msg.id !== botMessageId),
        {
          id: Date.now().toString(),
          type: "bot",
          text: "Sorry, I encountered an error while processing your request. Please try again.",
          isStreaming: false,
        },
      ]);
    }

    setLoading(false);
  };

  const renderMessageContent = (msg: Message) => {
    if (msg.type === "user") {
      return (
        <span className="whitespace-pre-wrap text-md">
          {msg.text as string}
        </span>
      );
    }

    if (msg.isStreaming && typeof msg.text === "string") {
      return (
        <div className="min-h-[20px]">
          <Typewriter
            options={{
              strings: [msg.text || ""],
              autoStart: true,
              delay: 15,
              cursor: "_",
              loop: false,
            }}
          />
        </div>
      );
    }

    if (Array.isArray(msg.text)) {
      return renderFlashcards(msg.text);
    }

    // Check if the message contains flashcard instructions and add buttons
    const messageText = msg.text as string;
    const hasFlashcardInstructions = messageText.includes("Starting interactive flashcard session!") || 
                                   messageText.includes("Flashcard: Word -") ||
                                   messageText.includes("Try to recall the meaning") ||
                                   (messageText.includes("Say") && (
                                     messageText.includes("guess") ||
                                     messageText.includes("reveal") ||
                                     messageText.includes("next") ||
                                     messageText.includes("quit")
                                   ));

    return (
      <div>
        <MarkdownRenderer content={messageText} />
        {hasFlashcardInstructions && (
          <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-gray-200">
            <button
              onClick={() => handleFlashcardCommand("guess")}
              className="px-3 py-2 bg-gradient-to-r from-yellow-500 to-yellow-600 hover:bg-[#3558c0] text-white rounded-lg text-sm font-medium transition-colors duration-200 flex items-center gap-1"
            >
               Guess
            </button>
            <button
              onClick={() => handleFlashcardCommand("reveal")}
              className="px-3 py-2 bg-gradient-to-r from-yellow-500 to-yellow-600 hover:bg-[#3a0063] text-white rounded-lg text-sm font-medium transition-colors duration-200 flex items-center gap-1"
            >
              Reveal
            </button>
            <button
              onClick={() => handleFlashcardCommand("next")}
              className="px-3 py-2 bg-gradient-to-r from-yellow-400 to-yellow-600 hover:bg-[#e6c200] text-black rounded-lg text-sm font-medium transition-colors duration-200 flex items-center gap-1"
            >
              ⏭ Next
            </button>
            <button
              onClick={() => handleFlashcardCommand("quit")}
              className="px-3 py-2 bg-gradient-to-r from-yellow-400 to-yellow-600 hover:bg-[#b31234] text-white rounded-lg text-sm font-medium transition-colors duration-200 flex items-center gap-1"
            >
              Quit
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden">
      {/* Background video */}
      <video
        autoPlay
        loop
        muted
        playsInline
        className="absolute inset-0 w-full h-full object-cover"
      >
        <source src="/background.mp4" type="video/mp4" />
        <source src="/background.webm" type="video/webm" />
        Your browser does not support the video tag.
      </video>

      {/* Gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-br from-yellow-500/30 via-black/70 to-black/90 animate-pulse"></div>

      {/* Floating particles */}
      <div className="absolute inset-0">
        {[...Array(20)].map((_, i) => (
          <div
            key={i}
            className="absolute bg-yellow-400 rounded-full opacity-50 animate-bounce"
            style={{
              width: "10px",
              height: "10px",
              top: `${Math.random() * 100}%`,
              left: `${Math.random() * 100}%`,
              animationDuration: `${2 + Math.random() * 3}s`,
              animationDelay: `${Math.random() * 2}s`,
            }}
          ></div>
        ))}
      </div>

      {/* Chat container */}
      <div className="relative z-10 w-full max-w-3xl px-6 py-8">
        <div className="text-center mb-4">
          <h1 className="text-4xl font-extrabold text-yellow-400 drop-shadow-lg mb-1">
            🎓GRE Smart Guide
          </h1>
          <p className="text-white/80 text-md">Implies high-quality, premium tutoring experience</p>
        </div>

        {/* Chat box */}
        <div
          ref={chatContainerRef}
          className="bg-white/10 backdrop-blur-xl rounded-2xl shadow-2xl border border-yellow-400/40 p-4 h-[28rem] overflow-y-auto flex flex-col space-y-3"
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`p-3 rounded-2xl max-w-md shadow-lg transition-all duration-300 ${
                msg.type === "user"
                  ? "bg-gradient-to-r from-yellow-400 to-yellow-500 text-black font-semibold self-end"
                  : Array.isArray(msg.text)
                  ? "bg-transparent shadow-none p-0"
                  : "bg-white/80 text-gray-900 self-start border border-yellow-200/50"
              }`}
            >
              {renderMessageContent(msg)}
            </div>
          ))}

          {loading && (
            <div className="p-3 rounded-lg bg-white/70 text-gray-800 self-start animate-pulse flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-yellow-400 border-t-transparent rounded-full animate-spin"></div>
              <span className="text-sm font-medium">GRE Coach is thinking...</span>
            </div>
          )}
        </div>

        {/* Input form */}
        <form onSubmit={handleSubmit} className="flex items-center mt-4">
          <div
            className="flex items-center w-full rounded-2xl shadow-md px-3 border-2 border-yellow-300/40 transition-all duration-200"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 bg-transparent p-3 text-white/80 placeholder-gray-600 focus:outline-none text-md"
              placeholder="Ask me about GRE prep..."
              disabled={loading}
            />

            {/* Dynamic Mic / Send */}
            {input.trim() === "" ? (
              <button
                type="button"
                onClick={handleVoiceInput}
                disabled={loading}
                className="relative p-2 rounded-full text-black transition-all duration-200 flex items-center justify-center"
                title="Start voice input"
              >
                {/* Mic Line Waves Effect */}
                {isListening && (
                  <>
                    <span className="absolute inline-flex h-10 w-10 rounded-full border-2 border-white/80 opacity-70 animate-ping"></span>
                    <span className="absolute inline-flex h-14 w-14 rounded-full border border-white/80 opacity-50 animate-ping delay-150"></span>
                  </>
                )}
                <Mic size={25} className="text-white relative z-10" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={loading}
                className="py-3 px-3 rounded-2xl text-white/80 font-bold shadow text-lg transition-all duration-200 hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send size={24} />
              </button>
            )}
          </div>
        </form>

        {process.env.NODE_ENV === "development" && (
          <div className="mt-2 text-xs text-white/50 text-center">
            Conversation ID: {conversationId?.slice(0, 8) || "new"}...
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatPage;




// "use client";

// import { useEffect, useRef, useState } from "react";
// import Typewriter from "typewriter-effect";
// import ReactMarkdown from "react-markdown";
// import rehypeRaw from "rehype-raw";
// import { FlashcardArray } from "react-quizlet-flashcard";
// import "react-quizlet-flashcard/dist/index.css";
// import { Mic, MicOff, Send } from "lucide-react";


// interface FlashcardData {
//   word: string;
//   meaning: string;
//   synonyms: string[];
//   example: string;
// }

// interface Message {
//   type: "user" | "bot";
//   text: string | FlashcardData[];
//   id: string;
//   isStreaming: boolean;
// }

// const ChatPage = () => {
//   const [input, setInput] = useState("");
//   const [messages, setMessages] = useState<Message[]>([]);
//   const [loading, setLoading] = useState(false);
//   const [isListening, setIsListening] = useState(false);
//   const [conversationId, setConversationId] = useState<string | null>(null);
//   const chatContainerRef = useRef<HTMLDivElement>(null);
//   const recognitionRef = useRef<SpeechRecognition | null>(null);

//   // Speech recognition setup
//   useEffect(() => {
//     if (typeof window !== "undefined") {
//       const SpeechRecognition =
//         (window as any).SpeechRecognition ||
//         (window as any).webkitSpeechRecognition;
//       if (SpeechRecognition) {
//         const recognition = new SpeechRecognition();
//         recognition.continuous = false;
//         recognition.interimResults = false;
//         recognition.lang = "en-US";

//         recognition.onresult = (event: SpeechRecognitionEvent) => {
//           setInput(event.results[0][0].transcript);
//           setIsListening(false);
//         };

//         recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
//           console.error("Speech recognition error:", event.error);
//           setIsListening(false);
//           setMessages((prev) => [
//             ...prev,
//             {
//               id: Date.now().toString(),
//               type: "bot",
//               text: `Speech recognition error: ${event.error}`,
//               isStreaming: false,
//             },
//           ]);
//         };

//         recognition.onend = () => setIsListening(false);
//         recognitionRef.current = recognition;
//       }
//     }
//   }, []);

//   // Auto-scroll to bottom
//   useEffect(() => {
//     if (chatContainerRef.current) {
//       chatContainerRef.current.scrollTop =
//         chatContainerRef.current.scrollHeight;
//     }
//   }, [messages]);

//   const handleVoiceInput = () => {
//     const recognition = recognitionRef.current;
//     if (!recognition) {
//       setMessages((prev) => [
//         ...prev,
//         {
//           id: Date.now().toString(),
//           type: "bot",
//           text: "Speech recognition is not supported in this browser.",
//           isStreaming: false,
//         },
//       ]);
//       return;
//     }

//     if (isListening) {
//       recognition.stop();
//     } else {
//       setIsListening(true);
//       recognition.start();
//     }
//   };

//   const MarkdownRenderer = ({ content }: { content: string }) => (
//     <ReactMarkdown
//       rehypePlugins={[rehypeRaw]}
//       components={{
//         h1: ({ children }) => (
//           <h1 className="text-2xl font-bold text-gray-800 mb-3">{children}</h1>
//         ),
//         h2: ({ children }) => (
//           <h2 className="text-xl font-semibold text-gray-700 mb-2">
//             {children}
//           </h2>
//         ),
//         p: ({ children }) => (
//           <p className="text-gray-700 mb-2 leading-relaxed">{children}</p>
//         ),
//         ul: ({ children }) => (
//           <ul className="list-disc list-inside mb-2 ml-4 text-gray-700">
//             {children}
//           </ul>
//         ),
//         ol: ({ children }) => (
//           <ol className="list-decimal list-inside mb-2 ml-4 text-gray-700">
//             {children}
//           </ol>
//         ),
//         li: ({ children }) => <li className="mb-1">{children}</li>,
//         strong: ({ children }) => (
//           <strong className="font-semibold text-gray-800">{children}</strong>
//         ),
//         code: ({ children }) => (
//           <code className="bg-gray-100 px-2 py-1 rounded text-sm font-mono">
//             {children}
//           </code>
//         ),
//       }}
//     >
//       {content}
//     </ReactMarkdown>
//   );

//   // Safe flashcard rendering
//   const renderFlashcards = (flashcards: FlashcardData[]) => {
//     if (!flashcards || flashcards.length === 0) {
//       return <p className="text-gray-600 italic">No flashcards available.</p>;
//     }

//     return (
//       <div className="space-y-4 flex justify-center">
//         <div
//           style={{
//             transform: "scale(0.8)",
//             transformOrigin: "center",
//             width: "100%",
//             maxWidth: "250px",
//           }}
//         >
//           <FlashcardArray
//             deck={flashcards.map((item, index) => ({
//               id: index + 1,
//               front: {
//                 html: (
//                   <div className="flex flex-col justify-center items-center h-full w-full p-4 rounded-xl bg-gradient-to-br from-yellow-600 to-yellow-200 text-black font-bold shadow-lg">
//                     <span className="text-4xl mb-2">{item.word}</span>
//                     <div className="text-lg opacity-90">
//                       <span className="font-semibold">Synonyms:</span>{" "}
//                       {item.synonyms?.join(", ") || "None"}
//                     </div>
//                   </div>
//                 ),
//               },
//               back: {
//                 html: (
//                   <div className="flex flex-col justify-center items-center h-full w-full p-4 rounded-xl bg-white text-gray-900 shadow-lg">
//                     <div className="text-2xl font-semibold mb-3 text-center">
//                       {item.meaning}
//                     </div>
//                     <div className="italic text-base text-gray-800 text-center">
//                       <span className="font-semibold">Example:</span>{" "}
//                       {item.example}
//                     </div>
//                   </div>
//                 ),
//               },
//             }))}
//           />
//         </div>
//         <div className="text-center mt-4">
//           <p className="text-sm text-gray-800">Swipe or click to flip cards</p>
//         </div>
//       </div>
//     );
//   };

//   const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
//     e.preventDefault();
//     if (!input.trim()) return;

//     const userMessageId = Date.now().toString();
//     const userMessage: Message = {
//       id: userMessageId,
//       type: "user",
//       text: input,
//       isStreaming: false,
//     };
//     setMessages((prev) => [...prev, userMessage]);

//     const botMessageId = (Date.now() + 1).toString();
//     const placeholderMessage: Message = {
//       id: botMessageId,
//       type: "bot",
//       text: "",
//       isStreaming: true,
//     };
//     setMessages((prev) => [...prev, placeholderMessage]);

//     setLoading(true);
//     const currentInput = input;
//     setInput("");

//     try {
//       // Fixed URL - remove the conversation_id from the path
//       const response = await fetch(`http://127.0.0.1:8001/chat`, {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({
//           message: currentInput,
//           conversation_id: conversationId, // Send in body, not URL
//         }),
//       });

//       if (!response.ok) {
//         throw new Error(`HTTP error! status: ${response.status}`);
//       }

//       let fullResponse: string | FlashcardData[] = "";
//       let receivedConversationId = false;
//       const reader = response.body?.getReader();
//       const decoder = new TextDecoder();

//       if (reader) {
//         try {
//           while (true) {
//             const { done, value } = await reader.read();
//             if (done) break;

//             const chunk = decoder.decode(value);
//             const lines = chunk.split("\n").filter((line) => line.trim());

//             for (const line of lines) {
//               try {
//                 const event = JSON.parse(line);

//                 // Handle conversation_id (first message from backend)
//                 if (event.conversation_id && !receivedConversationId) {
//                   setConversationId(event.conversation_id);
//                   receivedConversationId = true;
//                   console.log("Received conversation ID:", event.conversation_id);
//                   continue;
//                 }

//                 // Handle text deltas
//                 if (event.type === "text_delta" && event.delta !== undefined) {
//                   if (Array.isArray(event.delta)) {
//                     // Handle flashcard data
//                     fullResponse = event.delta;
//                   } else {
//                     // Handle regular text
//                     fullResponse =
//                       typeof fullResponse === "string"
//                         ? fullResponse + event.delta
//                         : event.delta;
//                   }

//                   setMessages((prev) =>
//                     prev.map((msg) =>
//                       msg.id === botMessageId
//                         ? { ...msg, text: fullResponse, isStreaming: true }
//                         : msg
//                     )
//                   );
//                 } 
//                 // Handle content completion
//                 else if (event.type === "content_done") {
//                   setMessages((prev) =>
//                     prev.map((msg) =>
//                       msg.id === botMessageId
//                         ? { ...msg, text: fullResponse, isStreaming: false }
//                         : msg
//                     )
//                   );
//                 }
//                 // Handle other event types for debugging
//                 else if (event.type) {
//                   console.log("Received event:", event.type, event);
//                 }
//               } catch (parseError) {
//                 console.warn("Failed to parse stream line:", line, parseError);
//               }
//             }
//           }
//         } finally {
//           reader.releaseLock();
//         }
//       }
//     } catch (err) {
//       console.error("Error:", err);
//       setMessages((prev) => [
//         ...prev.filter((msg) => msg.id !== botMessageId),
//         {
//           id: Date.now().toString(),
//           type: "bot",
//           text: "Sorry, I encountered an error while processing your request. Please try again.",
//           isStreaming: false,
//         },
//       ]);
//     }

//     setLoading(false);
//   };

//   const renderMessageContent = (msg: Message) => {
//     if (msg.type === "user") {
//       return (
//         <span className="whitespace-pre-wrap text-md">
//           {msg.text as string}
//         </span>
//       );
//     }

//     if (msg.isStreaming && typeof msg.text === "string") {
//       return (
//         <div className="min-h-[20px]">
//           <Typewriter
//             options={{
//               strings: [msg.text || ""],
//               autoStart: true,
//               delay: 15,
//               cursor: "_",
//               loop: false,
//             }}
//           />
//         </div>
//       );
//     }

//     if (Array.isArray(msg.text)) {
//       return renderFlashcards(msg.text);
//     }

//     return <MarkdownRenderer content={msg.text as string} />;
//   };

//   return (
//     <div className="relative min-h-screen flex items-center justify-center overflow-hidden">
//       {/* Background video */}
//       <video
//         autoPlay
//         loop
//         muted
//         playsInline
//         className="absolute inset-0 w-full h-full object-cover"
//       >
//         <source src="/background.mp4" type="video/mp4" />
//         <source src="/background.webm" type="video/webm" />
//         Your browser does not support the video tag.
//       </video>

//       {/* Gradient overlay */}
//       <div className="absolute inset-0 bg-gradient-to-br from-yellow-500/30 via-black/70 to-black/90 animate-pulse"></div>

//       {/* Floating particles */}
//       <div className="absolute inset-0">
//         {[...Array(20)].map((_, i) => (
//           <div
//             key={i}
//             className="absolute bg-yellow-400 rounded-full opacity-50 animate-bounce"
//             style={{
//               width: "10px",
//               height: "10px",
//               top: `${Math.random() * 100}%`,
//               left: `${Math.random() * 100}%`,
//               animationDuration: `${2 + Math.random() * 3}s`,
//               animationDelay: `${Math.random() * 2}s`,
//             }}
//           ></div>
//         ))}
//       </div>

//       {/* Chat container */}
//       <div className="relative z-10 w-full max-w-3xl px-6 py-8">
//         <div className="text-center mb-4">
//           <h1 className="text-4xl font-extrabold text-yellow-400 drop-shadow-lg mb-1">
//             🎓GRE Smart Guide
//           </h1>
//           <p className="text-white/80 text-md">Implies high-quality, premium tutoring experience</p>
//         </div>

//         {/* Chat box */}
//         <div
//           ref={chatContainerRef}
//           className="bg-white/10 backdrop-blur-xl rounded-2xl shadow-2xl border border-yellow-400/40 p-4 h-[28rem] overflow-y-auto flex flex-col space-y-3"
//         >
//           {messages.map((msg) => (
//             <div
//               key={msg.id}
//               className={`p-3 rounded-2xl max-w-md shadow-lg transition-all duration-300 ${
//                 msg.type === "user"
//                   ? "bg-gradient-to-r from-yellow-400 to-yellow-500 text-black font-semibold self-end"
//                   : Array.isArray(msg.text)
//                   ? "bg-transparent shadow-none p-0"
//                   : "bg-white/80 text-gray-900 self-start border border-yellow-200/50"
//               }`}
//             >
//               {renderMessageContent(msg)}
//             </div>
//           ))}

//           {loading && (
//             <div className="p-3 rounded-lg bg-white/70 text-gray-800 self-start animate-pulse flex items-center gap-2">
//               <div className="w-4 h-4 border-2 border-yellow-400 border-t-transparent rounded-full animate-spin"></div>
//               <span className="text-sm font-medium">GRE Coach is thinking...</span>
//             </div>
//           )}
//         </div>

// {/* Input form */}
// <form onSubmit={handleSubmit} className="flex items-center mt-4">
// <div
//     className="flex items-center w-full rounded-2xl shadow-md px-3 border-2 border-yellow-300/40 transition-all duration-200"
//   >
//     <input
//       type="text"
//       value={input}
//       onChange={(e) => setInput(e.target.value)}
//       className="flex-1 bg-transparent p-3 text-white/80 placeholder-gray-600 focus:outline-none text-md"
//       placeholder="Ask me about GRE prep..."
//       disabled={loading}
//     />

//     {/* Dynamic Mic / Send */}
//     {input.trim() === "" ? (
//       <button
//         type="button"
//         onClick={handleVoiceInput}
//         disabled={loading}
//         className="relative p-2 rounded-full text-black transition-all duration-200 flex items-center justify-center"
//         title="Start voice input"
//       >
//         {/* Mic Line Waves Effect */}
//         {isListening && (
//           <>
//             <span className="absolute inline-flex h-10 w-10 rounded-full border-2 border-white/80 opacity-70 animate-ping"></span>
//             <span className="absolute inline-flex h-14 w-14 rounded-full border border-white/80 opacity-50 animate-ping delay-150"></span>
//           </>
//         )}
//         <Mic size={25} className="text-white relative z-10" />
//       </button>
//     ) : (
//       <button
//         type="submit"
//         disabled={loading}
//         className="py-3 px-3 rounded-2xl text-white/80 font-bold shadow text-lg transition-all duration-200 hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
//       >
//         <Send size={24} />
//       </button>
//     )}
//   </div>
// </form>

//         {process.env.NODE_ENV === "development" && (
//           <div className="mt-2 text-xs text-white/50 text-center">
//             Conversation ID: {conversationId?.slice(0, 8) || "new"}...
//           </div>
//         )}
//       </div>
//     </div>
//   );
// };

// export default ChatPage;