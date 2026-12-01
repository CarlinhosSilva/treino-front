export type UserRole = 'teacher' | 'student'

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  inviteCode?: string
  hasProfilePhoto: boolean
  age?: number | null
  weight?: number | null
  height?: number | null
}

export interface Student {
  id: string
  name: string
  email: string
  isActive: boolean
  age?: number | null
  weight?: number | null
  height?: number | null
}

export interface Exercise {
  id?: string
  libraryExerciseId?: string
  name: string
  sets: number
  repetitions: string
  restSeconds: number | null
  instructions: string
  hasVideo?: boolean
}

export interface LibraryExercise {
  id: string
  name: string
  instructions: string
  hasVideo: boolean
}

export interface TrainingDay {
  id?: string
  title: string
  exercises: Exercise[]
}

export interface TrainingPlan {
  id: string
  planId?: string
  title: string
  description: string
  days: TrainingDay[]
  assignedAt?: string
  teacherName?: string
}

export interface TeacherAssignment extends TrainingPlan {
  studentId: string
  studentName: string
  assignedAt: string
}

export interface DiscussionMessage {
  id: string
  message: string
  createdAt: string
  readAt?: string | null
  senderId: string
  senderName: string
  senderRole: UserRole
}

export interface NewMessageEvent {
  assignmentId: string
  exerciseId: string
  message: DiscussionMessage
}

export interface UnreadMessage extends DiscussionMessage {
  assignmentId: string
  exerciseId: string
  exerciseName: string
  planTitle: string
}

export interface Relationship {
  teacher: Student | null
  students: Student[]
}

export interface PlanDraft {
  title: string
  description: string
  days: Array<{
    title: string
    exercises: Array<{
      libraryExerciseId: string
      sets: number
      restSeconds: number
    }>
  }>
}
