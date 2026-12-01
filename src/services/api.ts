import type {
  PlanDraft,
  DiscussionMessage,
  LibraryExercise,
  Relationship,
  TeacherAssignment,
  TrainingPlan,
  UnreadMessage,
  User,
  UserRole,
} from '../types'

const TOKEN_KEY = 'treino.accessToken'
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')

function apiUrl(path: string): string {
  return `${API_BASE_URL}/api${path}`
}

interface AuthResponse {
  user: User
  token: string
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json')

  const token = localStorage.getItem(TOKEN_KEY)
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(apiUrl(path), { ...init, headers })
  const result = await response.json() as T & { error?: string }

  if (!response.ok) {
    throw new Error(result.error || 'Não foi possível concluir a solicitação.')
  }

  return result
}

export function saveToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

export function hasToken(): boolean {
  return Boolean(localStorage.getItem(TOKEN_KEY))
}

export function getAccessToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function register(data: {
  name: string
  email: string
  password: string
  role: UserRole
  age?: number
  weight?: number
  height?: number
}): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function login(email: string, password: string): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export function getCurrentUser(): Promise<{ user: User }> {
  return request<{ user: User }>('/auth/me')
}

export function updateProfile(data: {
  name: string
  email: string
  age?: number
  weight?: number
  height?: number
  currentPassword?: string
  newPassword?: string
}): Promise<{ user: User }> {
  return request<{ user: User }>('/auth/profile', {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

export async function getProfilePhotoUrl(): Promise<string | null> {
  const headers = new Headers()
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(apiUrl('/auth/profile/photo'), { headers })
  if (response.status === 404) return null
  if (!response.ok) {
    const result = await response.json() as { error?: string }
    throw new Error(result.error || 'Não foi possível carregar a foto de perfil.')
  }
  return URL.createObjectURL(await response.blob())
}

export async function uploadProfilePhoto(file: File): Promise<void> {
  const headers = new Headers()
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const formData = new FormData()
  formData.append('photo', file)
  const response = await fetch(apiUrl('/auth/profile/photo'), {
    method: 'PUT',
    headers,
    body: formData,
  })
  const result = await response.json() as { error?: string }
  if (!response.ok) {
    throw new Error(result.error || 'Não foi possível salvar a foto de perfil.')
  }
}

export function getRelationship(): Promise<Relationship> {
  return request<Relationship>('/relationships/me')
}

export function updateStudentStatus(studentId: string, isActive: boolean): Promise<{ isActive: boolean }> {
  return request<{ isActive: boolean }>(
    `/relationships/${encodeURIComponent(studentId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    },
  )
}

export function claimTeacher(code: string): Promise<{ teacher: { name: string } }> {
  return request<{ teacher: { name: string } }>('/relationships/claim', {
    method: 'POST',
    body: JSON.stringify({ code }),
  })
}

export function getPlans(): Promise<{ plans: TrainingPlan[] }> {
  return request<{ plans: TrainingPlan[] }>('/plans')
}

export function getExerciseLibrary(): Promise<{ exercises: LibraryExercise[] }> {
  return request<{ exercises: LibraryExercise[] }>('/exercises')
}

export function createLibraryExercise(data: {
  name: string
  instructions: string
}): Promise<{ exercise: LibraryExercise }> {
  return request<{ exercise: LibraryExercise }>('/exercises', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function deleteLibraryExercise(exerciseId: string): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/exercises/${encodeURIComponent(exerciseId)}`, {
    method: 'DELETE',
  })
}

export function getAssignments(): Promise<{ assignments: TeacherAssignment[] }> {
  return request<{ assignments: TeacherAssignment[] }>('/assignments')
}

export function getUnreadMessages(): Promise<{ unreadCount: number; messages: UnreadMessage[] }> {
  return request<{ unreadCount: number; messages: UnreadMessage[] }>('/assignments/unread')
}

export function createPlan(plan: PlanDraft): Promise<{ plan: TrainingPlan }> {
  return request<{ plan: TrainingPlan }>('/plans', {
    method: 'POST',
    body: JSON.stringify(plan),
  })
}

export function deleteTrainingPlan(planId: string): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/plans/${encodeURIComponent(planId)}`, {
    method: 'DELETE',
  })
}

export function assignPlan(planId: string, studentId: string): Promise<{ assigned: boolean }> {
  return request<{ assigned: boolean }>(`/plans/${planId}/assignments`, {
    method: 'POST',
    body: JSON.stringify({ studentId }),
  })
}

export async function uploadLibraryExerciseVideo(exerciseId: string, file: File): Promise<void> {
  const headers = new Headers()
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const formData = new FormData()
  formData.append('video', file)
  const response = await fetch(apiUrl(`/exercises/library/${encodeURIComponent(exerciseId)}/video`), {
    method: 'POST',
    headers,
    body: formData,
  })
  const result = await response.json() as { error?: string }
  if (!response.ok) {
    throw new Error(result.error || 'Não foi possível enviar o vídeo.')
  }
}

export async function getLibraryExerciseVideoUrl(exerciseId: string): Promise<string> {
  const headers = new Headers()
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(apiUrl(`/exercises/library/${encodeURIComponent(exerciseId)}/video`), {
    headers,
  })
  if (!response.ok) {
    const result = await response.json() as { error?: string }
    throw new Error(result.error || 'Não foi possível carregar o vídeo.')
  }
  return URL.createObjectURL(await response.blob())
}

export async function getExerciseVideoUrl(exerciseId: string): Promise<string> {
  const headers = new Headers()
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(apiUrl(`/exercises/${encodeURIComponent(exerciseId)}/video`), {
    headers,
  })
  if (!response.ok) {
    const result = await response.json() as { error?: string }
    throw new Error(result.error || 'Não foi possível carregar o vídeo.')
  }
  return URL.createObjectURL(await response.blob())
}

export function getExerciseMessages(
  assignmentId: string,
  exerciseId: string,
): Promise<{ messages: DiscussionMessage[] }> {
  return request<{ messages: DiscussionMessage[] }>(
    `/assignments/${encodeURIComponent(assignmentId)}/exercises/${encodeURIComponent(exerciseId)}/messages`,
  )
}

export function sendExerciseMessage(
  assignmentId: string,
  exerciseId: string,
  message: string,
): Promise<{ message: DiscussionMessage }> {
  return request<{ message: DiscussionMessage }>(
    `/assignments/${encodeURIComponent(assignmentId)}/exercises/${encodeURIComponent(exerciseId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({ message }),
    },
  )
}
