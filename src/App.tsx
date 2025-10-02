import Anthropic from '@anthropic-ai/sdk';
import { useEffect, useRef, useState } from 'react';
import './App.css';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

function App() {
  const [files, setFiles] = useState<File[]>([]);
  const [question, setQuestion] = useState(
    'what is the definition of confidentiality?'
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [apiKey, setApiKey] = useState(
    import.meta.env.VITE_ANTHROPIC_API_KEY || ''
  );
  const [pdfProcessed, setPdfProcessed] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(
    null
  );
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFiles(Array.from(e.target.files));
    }
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const result = reader.result as string;
        const base64 = result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = reject;
    });
  };

  const sendChatMessage = async (
    userMessage: string,
    assistantMessageId: string
  ): Promise<void> => {
    try {
      const anthropic = new Anthropic({
        apiKey: apiKey,
        dangerouslyAllowBrowser: true,
      });

      const apiMessages: any[] = [];

      if (!pdfProcessed && files.length > 0) {
        const content: any[] = [];

        for (const file of files) {
          const base64 = await fileToBase64(file);
          content.push({
            type: 'document',
            source: {
              type: 'base64',
              media_type: 'application/pdf',
              data: base64,
            },
          });
        }

        content.push({
          type: 'text',
          text: userMessage,
        });

        apiMessages.push({
          role: 'user',
          content: content,
        });
      } else {
        for (const message of messages) {
          apiMessages.push({
            role: message.role,
            content: message.content,
          });
        }

        apiMessages.push({
          role: 'user',
          content: userMessage,
        });
      }

      setStreamingMessageId(assistantMessageId);

      const stream = await anthropic.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2000,
        messages: apiMessages,
        stream: true,
      });

      let fullResponse = '';

      for await (const chunk of stream) {
        if (chunk.type === 'content_block_delta') {
          fullResponse += chunk.delta.text;

          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessageId
                ? { ...msg, content: fullResponse }
                : msg
            )
          );
        }
      }

      setStreamingMessageId(null);
    } catch (error) {
      setStreamingMessageId(null);
      throw error;
    }
  };

  const handleSendMessage = async () => {
    if (!apiKey) {
      alert('Please enter your Anthropic API key');
      return;
    }

    if (!question.trim()) {
      return;
    }

    if (!pdfProcessed && files.length === 0) {
      alert('Please select PDFs for the first message');
      return;
    }

    setLoading(true);

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: question,
      timestamp: new Date(),
    };

    const assistantMessage: Message = {
      id: (Date.now() + 1).toString(),
      role: 'assistant',
      content: '',
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setQuestion('');

    try {
      await sendChatMessage(question, assistantMessage.id);

      if (!pdfProcessed && files.length > 0) {
        setPdfProcessed(true);
      }
    } catch (error) {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMessage.id
            ? {
                ...msg,
                content: `Error: ${
                  error instanceof Error ? error.message : 'Unknown error'
                }`,
              }
            : msg
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const clearConversation = () => {
    setMessages([]);
    setPdfProcessed(false);
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const isSetupMode = messages.length === 0;

  return (
    <div className={`app ${isSetupMode ? 'setup-mode' : 'chat-mode'}`}>
      {isSetupMode && (
        <>
          <div className="library-header">
            <h1>📚 The Digital Library</h1>
            <p className="subtitle">Your personal AI librarian for PDF documents</p>
          </div>

          <div className='setup-form'>
            <div className='input-group'>
              <label htmlFor='apiKey'>🔑 API Key</label>
              <input
                id='apiKey'
                type='password'
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder='Enter your Anthropic API key'
              />
            </div>

            <div className='input-group'>
              <label htmlFor='files'>📄 Upload Documents</label>
              <input
                id='files'
                type='file'
                multiple
                accept='.pdf'
                onChange={handleFileChange}
              />
              {files.length > 0 && (
                <div className="file-preview">
                  {files.map((file, index) => (
                    <div key={index} className="file-item">
                      📖 {file.name}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {!isSetupMode && (
        <div className="chat-header">
          <div className="library-title">
            <h2>📚 The Digital Library</h2>
            <div className="document-info">
              {files.length} document{files.length !== 1 ? 's' : ''} loaded
              <button className="clear-btn" onClick={clearConversation}>
                New Session
              </button>
            </div>
          </div>
        </div>
      )}

      {messages.length > 0 && (
        <div className='chat-history'>
          <div className='messages'>
            {messages.map((message) => (
              <div
                key={message.id}
                className={`message ${message.role}`}
              >
                <div className='message-header'>
                  <div className="message-avatar">
                    {message.role === 'user' ? '👤' : '🤖'}
                  </div>
                  <div className="message-meta">
                    <strong>{message.role === 'user' ? 'You' : 'Librarian'}</strong>
                    <span className='timestamp'>
                      {message.timestamp.toLocaleTimeString()}
                    </span>
                  </div>
                </div>
                <div className='message-content'>
                  {message.content ||
                    (streamingMessageId === message.id ? (
                      <div className='typing-indicator'>
                        <span></span>
                        <span></span>
                        <span></span>
                      </div>
                    ) : (
                      ''
                    ))}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        </div>
      )}

      <div className='chat-input'>
        <div className='input-group'>
          <textarea
            id='question'
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder={
              pdfProcessed
                ? 'Continue the conversation...'
                : 'Ask a question about the PDFs...'
            }
            rows={3}
            disabled={loading}
          />
        </div>

        <button
          onClick={handleSendMessage}
          disabled={loading || !question.trim()}
        >
          {loading ? 'Sending...' : 'Send'}
        </button>
      </div>

      {loading && (
        <div className='loading'>
          <p>Thinking...</p>
        </div>
      )}
    </div>
  );
}

export default App;
