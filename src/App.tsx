import { useState } from 'react'
import Anthropic from '@anthropic-ai/sdk'
import './App.css'

interface QueryResult {
  filename: string
  result: string
  error?: string
}

function App() {
  const [files, setFiles] = useState<File[]>([])
  const [question, setQuestion] = useState('')
  const [results, setResults] = useState<QueryResult[]>([])
  const [loading, setLoading] = useState(false)
  const [apiKey, setApiKey] = useState(import.meta.env.VITE_ANTHROPIC_API_KEY || '')

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFiles(Array.from(e.target.files))
    }
  }

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.readAsDataURL(file)
      reader.onload = () => {
        const result = reader.result as string
        const base64 = result.split(',')[1]
        resolve(base64)
      }
      reader.onerror = reject
    })
  }

  const queryPDF = async (file: File, question: string): Promise<QueryResult> => {
    try {
      const base64 = await fileToBase64(file)
      
      const anthropic = new Anthropic({
        apiKey: apiKey,
        dangerouslyAllowBrowser: true
      })

      const response = await anthropic.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1000,
        messages: [{
          role: 'user',
          content: [
            {
              type: 'document',
              source: {
                type: 'base64',
                media_type: 'application/pdf',
                data: base64
              }
            },
            {
              type: 'text',
              text: question
            }
          ]
        }]
      })

      return {
        filename: file.name,
        result: response.content[0].type === 'text' ? response.content[0].text : 'No text response'
      }
    } catch (error) {
      return {
        filename: file.name,
        result: '',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  const handleAsk = async () => {
    if (!apiKey) {
      alert('Please enter your Anthropic API key')
      return
    }
    
    if (files.length === 0 || !question.trim()) {
      alert('Please select PDFs and enter a question')
      return
    }

    setLoading(true)
    setResults([])

    try {
      const promises = files.map(file => queryPDF(file, question))
      const results = await Promise.all(promises)
      setResults(results)
    } catch (error) {
      console.error('Error processing PDFs:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="app">
      <h1>PDF Query App</h1>
      
      <div className="form">
        <div className="input-group">
          <label htmlFor="apiKey">Anthropic API Key:</label>
          <input
            id="apiKey"
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Enter your Anthropic API key"
          />
        </div>

        <div className="input-group">
          <label htmlFor="files">Upload PDFs:</label>
          <input
            id="files"
            type="file"
            multiple
            accept=".pdf"
            onChange={handleFileChange}
          />
        </div>

        <div className="input-group">
          <label htmlFor="question">Question:</label>
          <textarea
            id="question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Enter your question about the PDFs"
            rows={3}
          />
        </div>

        <button onClick={handleAsk} disabled={loading}>
          {loading ? 'Processing...' : 'Ask'}
        </button>
      </div>

      {loading && (
        <div className="loading">
          <p>Processing {files.length} PDF{files.length !== 1 ? 's' : ''}...</p>
        </div>
      )}

      {results.length > 0 && (
        <div className="results">
          <h2>Results</h2>
          {results.map((result, index) => (
            <div key={index} className="result-card">
              <h3>{result.filename}</h3>
              {result.error ? (
                <div className="error">Error: {result.error}</div>
              ) : (
                <div className="answer">{result.result}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default App
