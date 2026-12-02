import { describe, expect, it } from 'vitest'
import { parseQuestions, summarizeQuestions, validAnswer } from './questions'

const input = {
  questions: [
    { question: 'Which lib?', header: 'Lib', multiSelect: false, options: [{ label: 'A', description: 'a' }, { label: 'B', description: 'b', preview: '# B' }] }
  ]
}

describe('questions', () => {
  it('parses a valid input and keeps previews', () => {
    const qs = parseQuestions(input)
    expect(qs?.[0].options[1].preview).toBe('# B')
  })
  it('rejects malformed input', () => {
    expect(parseQuestions({})).toBeNull()
    expect(parseQuestions({ questions: [{ question: 'x', options: [{ label: 'A' }] }] })).toBeNull()
    expect(parseQuestions({ questions: [] })).toBeNull()
  })
  it('validates answers per question', () => {
    const qs = parseQuestions(input)!
    expect(validAnswer(qs, { answers: { 'Which lib?': 'A' } })).toBe(true)
    expect(validAnswer(qs, { answers: { 'Which lib?': ' ' } })).toBe(false)
    expect(validAnswer(qs, undefined)).toBe(false)
  })
  it('summarizes with and without a result', () => {
    expect(summarizeQuestions(JSON.stringify(input))).toEqual(['Lib: Which lib?'])
    expect(summarizeQuestions(JSON.stringify(input), 'answered: "Which lib?"="B"')).toEqual(['Lib: Which lib? -> B'])
    expect(summarizeQuestions('not json')).toBeNull()
  })
})
