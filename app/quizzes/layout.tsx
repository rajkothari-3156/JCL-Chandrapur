import { redirect } from 'next/navigation'

// Quizzes are hidden for now; all /quizzes pages redirect home.
// The quiz pages and APIs are kept so they can be re-enabled by deleting this file.
export default function QuizzesLayout(): never {
  redirect('/')
}
