<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from 'vue'
import ExerciseDiscussion from './components/ExerciseDiscussion.vue'
import ExerciseVideo from './components/ExerciseVideo.vue'
import {
  assignPlan,
  claimTeacher,
  clearToken,
  createLibraryExercise,
  createPlan,
  deleteLibraryExercise,
  deleteTrainingPlan,
  getAssignments,
  getAccessToken,
  getCurrentUser,
  getExerciseLibrary,
  getProfilePhotoUrl,
  getPlans,
  getRelationship,
  getUnreadMessages,
  hasToken,
  login,
  register,
  saveToken,
  updateProfile,
  updateStudentStatus,
  uploadProfilePhoto,
} from './services/api'
import { connectRealtime, type RealtimeSocket } from './services/realtime'
import type {
  NewMessageEvent,
  LibraryExercise,
  PlanDraft,
  Relationship,
  Student,
  TeacherAssignment,
  TrainingPlan,
  UnreadMessage,
  User,
  UserRole,
} from './types'

const user = ref<User | null>(null)
const profilePhotoUrl = ref<string | null>(null)
const unreadMessages = ref<UnreadMessage[]>([])
const unreadMessageCount = ref(0)
const latestRealtimeMessage = ref<NewMessageEvent | null>(null)
const realtimeSocket = ref<RealtimeSocket | null>(null)
const realtimeConnected = ref(false)
const isUnreadPanelOpen = ref(false)
const isProfileEditorOpen = ref(false)
const selectedProfilePhoto = ref<File | null>(null)
const profilePhotoInput = ref<HTMLInputElement | null>(null)
const plans = ref<TrainingPlan[]>([])
const exerciseLibrary = ref<LibraryExercise[]>([])
const assignments = ref<TeacherAssignment[]>([])
const relationship = ref<Relationship>({ teacher: null, students: [] })
const loading = ref(true)
const saving = ref(false)
const isRegistering = ref(false)
const errorMessage = ref('')
const profileSuccessMessage = ref('')
const inviteCode = ref('')
const assignmentTargets = reactive<Record<string, string>>({})
const authForm = reactive({
  name: '',
  email: '',
  password: '',
  role: 'student' as UserRole,
  age: undefined as number | undefined,
  weight: undefined as number | undefined,
  height: undefined as number | undefined,
})
const profileForm = reactive({
  name: '',
  email: '',
  age: undefined as number | undefined,
  weight: undefined as number | undefined,
  height: undefined as number | undefined,
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})

function makeExercise() {
  return {
    libraryExerciseId: '',
    sets: 3,
    restSeconds: 60,
  }
}

function makeDay(index: number) {
  return { title: `Dia ${index}`, exercises: [makeExercise()] }
}

const draft = reactive<PlanDraft>({
  title: '',
  description: '',
  days: [makeDay(1)],
})

const isPlanFormOpen = ref(false)
const isTeacher = computed(() => user.value?.role === 'teacher')
const activeStudents = computed(() => relationship.value.students.filter((student) => student.isActive))
const greetingName = computed(() => user.value?.name.trim().split(/\s+/)[0] ?? '')

function clearMessages() {
  errorMessage.value = ''
  profileSuccessMessage.value = ''
}

function showError(error: unknown) {
  errorMessage.value = error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
}

async function refreshDashboard() {
  const [nextRelationship, nextPlans, nextAssignments, nextExerciseLibrary] = await Promise.all([
    getRelationship(),
    getPlans(),
    user.value?.role === 'teacher'
      ? getAssignments()
      : Promise.resolve({ assignments: [] as TeacherAssignment[] }),
    user.value?.role === 'teacher'
      ? getExerciseLibrary()
      : Promise.resolve({ exercises: [] as LibraryExercise[] }),
  ])
  relationship.value = nextRelationship
  plans.value = nextPlans.plans
  assignments.value = nextAssignments.assignments
  exerciseLibrary.value = nextExerciseLibrary.exercises
}

async function refreshUnreadMessages() {
  try {
    const result = await getUnreadMessages()
    unreadMessages.value = result.messages
    unreadMessageCount.value = result.unreadCount
  } catch (error) {
    showError(error)
  }
}

function connectToRealtime(token: string) {
  realtimeSocket.value?.disconnect()
  const socket = connectRealtime(token)
  realtimeSocket.value = socket
  socket.on('connect', () => {
    realtimeConnected.value = true
    void refreshDashboard().catch(showError)
    void refreshUnreadMessages()
  })
  socket.on('disconnect', () => {
    realtimeConnected.value = false
  })
  socket.on('connect_error', () => {
    realtimeConnected.value = false
  })
  socket.on('new-message', (event) => {
    latestRealtimeMessage.value = event
    void refreshUnreadMessages()
  })
  socket.on('dashboard-updated', () => {
    void refreshDashboard().catch(showError)
    void refreshUnreadMessages()
  })
}

async function openDiscussion(assignmentId: string, exerciseId: string): Promise<boolean> {
  isUnreadPanelOpen.value = false
  await nextTick()
  const discussion = document.getElementById(`discussion-${assignmentId}-${exerciseId}`)
  if (!(discussion instanceof HTMLDetailsElement)) return false

  let parent = discussion.parentElement
  while (parent) {
    if (parent instanceof HTMLDetailsElement) parent.open = true
    parent = parent.parentElement
  }
  discussion.open = true
  await nextTick()
  discussion.scrollIntoView({ behavior: 'smooth', block: 'center' })
  return true
}

async function openUnreadMessage(message: UnreadMessage) {
  await openDiscussion(message.assignmentId, message.exerciseId)
}

function formatNotificationDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value))
}

async function refreshProfilePhoto() {
  const nextPhotoUrl = await getProfilePhotoUrl()
  if (profilePhotoUrl.value) URL.revokeObjectURL(profilePhotoUrl.value)
  profilePhotoUrl.value = nextPhotoUrl
}

function resetPasswordFields() {
  profileForm.currentPassword = ''
  profileForm.newPassword = ''
  profileForm.confirmPassword = ''
}

function toggleProfileEditor() {
  if (isProfileEditorOpen.value) {
    isProfileEditorOpen.value = false
    resetPasswordFields()
    return
  }

  if (user.value) {
    profileForm.name = user.value.name
    profileForm.email = user.value.email
    profileForm.age = user.value.age ?? undefined
    profileForm.weight = user.value.weight == null ? undefined : Number(user.value.weight)
    profileForm.height = user.value.height == null ? undefined : Number(user.value.height)
  }
  isProfileEditorOpen.value = true
}

async function saveProfile() {
  clearMessages()
  if (profileForm.newPassword !== profileForm.confirmPassword) {
    errorMessage.value = 'A confirmação da nova senha não corresponde.'
    return
  }
  if (profileForm.currentPassword && !profileForm.newPassword) {
    errorMessage.value = 'Informe a nova senha para concluir a alteração.'
    return
  }
  if (profileForm.newPassword && !profileForm.currentPassword) {
    errorMessage.value = 'Informe a senha atual para alterá-la.'
    return
  }

  saving.value = true
  try {
    const profile = await updateProfile({
      name: profileForm.name,
      email: profileForm.email,
      ...(user.value?.role === 'student'
        ? {
            age: profileForm.age,
            weight: profileForm.weight,
            height: profileForm.height,
          }
        : {}),
      ...(profileForm.newPassword
        ? {
            currentPassword: profileForm.currentPassword,
            newPassword: profileForm.newPassword,
          }
        : {}),
    })
    user.value = profile.user
    resetPasswordFields()
    await refreshDashboard()
    profileSuccessMessage.value = 'Perfil atualizado.'
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

function selectProfilePhoto(event: Event) {
  const input = event.target as HTMLInputElement
  selectedProfilePhoto.value = input.files?.[0] ?? null
}

async function saveProfilePhoto() {
  if (!selectedProfilePhoto.value) {
    errorMessage.value = 'Selecione uma foto de perfil.'
    return
  }

  clearMessages()
  saving.value = true
  try {
    await uploadProfilePhoto(selectedProfilePhoto.value)
    await refreshProfilePhoto()
    selectedProfilePhoto.value = null
    if (profilePhotoInput.value) profilePhotoInput.value.value = ''
    if (user.value) user.value.hasProfilePhoto = true
    profileSuccessMessage.value = 'Foto de perfil atualizada.'
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

async function startSession(auth: { user: User; token: string }) {
  saveToken(auth.token)
  user.value = auth.user
  await refreshDashboard()
  connectToRealtime(auth.token)
  await refreshUnreadMessages()
  try {
    await refreshProfilePhoto()
  } catch (error) {
    showError(error)
  }
}

async function submitAuth() {
  clearMessages()
  saving.value = true
  try {
    const result = isRegistering.value
      ? await register(authForm)
      : await login(authForm.email, authForm.password)
    await startSession(result)
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

async function connectToTeacher() {
  clearMessages()
  saving.value = true
  try {
    await claimTeacher(inviteCode.value)
    inviteCode.value = ''
    await refreshDashboard()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

function addDay() {
  draft.days.push(makeDay(draft.days.length + 1))
}

function removeDay(dayIndex: number) {
  if (draft.days.length > 1) draft.days.splice(dayIndex, 1)
}

function addExercise(dayIndex: number) {
  draft.days[dayIndex].exercises.push(makeExercise())
}

function removeExercise(dayIndex: number, exerciseIndex: number) {
  const exercises = draft.days[dayIndex].exercises
  if (exercises.length > 1) exercises.splice(exerciseIndex, 1)
}

const exerciseForm = reactive({ name: '', instructions: '' })
const isExerciseFormOpen = ref(false)

async function submitLibraryExercise() {
  clearMessages()
  saving.value = true
  try {
    await createLibraryExercise(exerciseForm)
    exerciseForm.name = ''
    exerciseForm.instructions = ''
    isExerciseFormOpen.value = false
    await refreshDashboard()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

async function removeLibraryExercise(exercise: LibraryExercise) {
  if (!window.confirm(`Excluir o exercício "${exercise.name}" do catálogo?`)) return

  clearMessages()
  saving.value = true
  try {
    await deleteLibraryExercise(exercise.id)
    await refreshDashboard()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

async function submitPlan() {
  clearMessages()
  saving.value = true
  try {
    await createPlan(draft)
    draft.title = ''
    draft.description = ''
    draft.days.splice(0, draft.days.length, makeDay(1))
    await refreshDashboard()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

async function assign(plan: TrainingPlan) {
  const studentId = assignmentTargets[plan.id]
  if (!studentId) {
    errorMessage.value = 'Escolha um aluno para atribuir este plano.'
    return
  }

  clearMessages()
  saving.value = true
  try {
    await assignPlan(plan.id, studentId)
    await refreshDashboard()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

function planHasAssignments(planId: string): boolean {
  return assignments.value.some((assignment) => assignment.planId === planId)
}

async function removePlan(plan: TrainingPlan) {
  if (!window.confirm(`Excluir o plano "${plan.title}"?`)) return

  clearMessages()
  saving.value = true
  try {
    await deleteTrainingPlan(plan.id)
    await refreshDashboard()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

async function toggleStudentStatus(student: Student) {
  clearMessages()
  saving.value = true
  try {
    await updateStudentStatus(student.id, !student.isActive)
    await refreshDashboard()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

async function videoUploaded() {
  clearMessages()
  try {
    await refreshDashboard()
  } catch (error) {
    showError(error)
  }
}

function studentMetrics(student: Student): string {
  const metrics = [
    student.age != null ? `${student.age} anos` : null,
    student.weight != null ? `${Number(student.weight)} kg` : null,
    student.height != null ? `${Number(student.height)} cm` : null,
  ].filter(Boolean).join(' · ')
  return metrics || 'Dados não informados'
}

onMounted(async () => {
  if (!hasToken()) {
    loading.value = false
    return
  }

  try {
    const result = await getCurrentUser()
    user.value = result.user
    await refreshDashboard()
    const token = getAccessToken()
    if (token) {
      connectToRealtime(token)
      await refreshUnreadMessages()
    }
    try {
      await refreshProfilePhoto()
    } catch (error) {
      showError(error)
    }
  } catch (error) {
    clearToken()
    showError(error)
  } finally {
    loading.value = false
  }

  if (user.value) {
    const params = new URLSearchParams(window.location.search)
    const assignmentId = params.get('assignment')
    const exerciseId = params.get('exercise')
    if (assignmentId && exerciseId && await openDiscussion(assignmentId, exerciseId)) {
      window.history.replaceState(null, '', window.location.pathname)
    }
  }
})

onUnmounted(() => {
  realtimeSocket.value?.disconnect()
  if (profilePhotoUrl.value) URL.revokeObjectURL(profilePhotoUrl.value)
})
</script>

<template>
  <main class="page-shell">
    <header class="topbar">
      <a class="brand" href="/" aria-label="Treino em Dia - início">
        <span class="brand-mark">T</span>
        <span>Treino em Dia</span>
      </a>
      <span class="topbar-note">Seu treino, mais perto.</span>
    </header>

    <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
    <p v-if="profileSuccessMessage" class="notice" role="status">{{ profileSuccessMessage }}</p>

    <section v-if="loading" class="panel loading-panel" aria-live="polite">
      Carregando…
    </section>

    <section v-else-if="!user" class="auth-layout">
      <div class="intro">
        <p class="eyebrow">TREINO ACOMPANHADO</p>
        <h1>Um plano claro.<br />Um passo de cada vez.</h1>
        <p>Professores organizam os treinos. Alunos consultam tudo pelo celular.</p>
      </div>

      <form class="panel auth-form" @submit.prevent="submitAuth">
        <div>
          <p class="eyebrow">{{ isRegistering ? 'COMECE POR AQUI' : 'BEM-VINDO DE VOLTA' }}</p>
          <h2>{{ isRegistering ? 'Criar conta' : 'Entrar' }}</h2>
        </div>
        <label v-if="isRegistering">
          Nome
          <input v-model.trim="authForm.name" autocomplete="name" required maxlength="120" />
        </label>
        <label>
          E-mail
          <input v-model.trim="authForm.email" type="email" autocomplete="email" required />
        </label>
        <label>
          Senha
          <input
            v-model="authForm.password"
            type="password"
            :autocomplete="isRegistering ? 'new-password' : 'current-password'"
            minlength="8"
            required
          />
        </label>
        <label v-if="isRegistering">
          Quero usar como
          <select v-model="authForm.role">
            <option value="student">Aluno</option>
            <option value="teacher">Professor</option>
          </select>
        </label>
        <div v-if="isRegistering && authForm.role === 'student'" class="field-grid">
          <label>
            Idade
            <input v-model.number="authForm.age" type="number" min="1" max="120" required />
          </label>
          <label>
            Peso (kg)
            <input v-model.number="authForm.weight" type="number" min="20" max="500" step="0.1" required />
          </label>
          <label>
            Altura (cm)
            <input v-model.number="authForm.height" type="number" min="50" max="250" step="0.1" required />
          </label>
        </div>
        <button class="button button-primary" :disabled="saving">
          {{ saving ? 'Aguarde…' : isRegistering ? 'Criar conta' : 'Entrar' }}
        </button>
        <button class="text-button" type="button" @click="isRegistering = !isRegistering; clearMessages()">
          {{ isRegistering ? 'Já tenho uma conta' : 'Ainda não tenho conta' }}
        </button>
      </form>
    </section>

    <section v-else class="dashboard">
      <div class="dashboard-actions">
        <div class="welcome-actions">
          <div class="notification-menu">
            <button
              class="button button-outline notification-toggle"
              type="button"
              :aria-expanded="isUnreadPanelOpen"
              :aria-label="`Mensagens, ${unreadMessageCount} não lidas`"
              @click="isUnreadPanelOpen = !isUnreadPanelOpen"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 4a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.4Z" />
              </svg>
              <span>Mensagens</span>
              <span v-if="unreadMessageCount" class="notification-count">
                {{ unreadMessageCount > 99 ? '99+' : unreadMessageCount }}
              </span>
            </button>
            <section v-if="isUnreadPanelOpen" class="notification-popover" aria-label="Mensagens não lidas">
              <div class="notification-heading">
                <strong>Mensagens não lidas</strong>
                <span>{{ realtimeConnected ? 'Ao vivo' : 'Reconectando…' }}</span>
              </div>
              <p v-if="!unreadMessages.length" class="field-hint">Nenhuma mensagem nova.</p>
              <button
                v-for="message in unreadMessages"
                :key="message.id"
                class="notification-item"
                type="button"
                @click="openUnreadMessage(message)"
              >
                <span class="notification-item-heading">
                  <strong>{{ message.senderName }}</strong>
                  <time :datetime="message.createdAt">{{ formatNotificationDate(message.createdAt) }}</time>
                </span>
                <span class="notification-context">{{ message.planTitle }} · {{ message.exerciseName }}</span>
                <span class="notification-preview">{{ message.message }}</span>
              </button>
            </section>
          </div>
          <button class="button button-outline" type="button" @click="toggleProfileEditor">
            {{ isProfileEditorOpen ? 'Fechar perfil' : 'Editar perfil' }}
          </button>
        </div>
      </div>
      <div class="welcome-row">
        <div class="profile-welcome">
          <img
            v-if="profilePhotoUrl"
            class="profile-avatar"
            :src="profilePhotoUrl"
            alt="Foto do perfil"
          />
          <span v-else class="profile-avatar profile-avatar-fallback">
            {{ greetingName.slice(0, 1).toUpperCase() }}
          </span>
          <div>
            <p class="eyebrow">{{ isTeacher ? 'ÁREA DO PROFESSOR' : 'ÁREA DO ALUNO' }}</p>
            <h1>Olá, {{ greetingName }}</h1>
          </div>
        </div>
      </div>

      <section v-if="isProfileEditorOpen" class="panel profile-panel">
        <div class="section-heading">
          <div>
            <p class="eyebrow">PERFIL</p>
            <h2>Editar perfil</h2>
          </div>
        </div>
        <div class="profile-photo-editor">
          <img
            v-if="profilePhotoUrl"
            class="profile-avatar"
            :src="profilePhotoUrl"
            alt="Foto atual do perfil"
          />
          <span v-else class="profile-avatar profile-avatar-fallback">
            {{ greetingName.slice(0, 1).toUpperCase() }}
          </span>
          <label>
            Foto de perfil
            <input
              ref="profilePhotoInput"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              @change="selectProfilePhoto"
            />
            <span class="field-hint">JPEG, PNG ou WebP, até 5 MB.</span>
          </label>
          <button
            class="button button-outline"
            type="button"
            :disabled="saving || !selectedProfilePhoto"
            @click="saveProfilePhoto"
          >
            Salvar foto
          </button>
        </div>
        <form class="profile-form" @submit.prevent="saveProfile">
          <label>
            Nome
            <input v-model.trim="profileForm.name" autocomplete="name" required maxlength="120" />
          </label>
          <label>
            E-mail
            <input v-model.trim="profileForm.email" type="email" autocomplete="email" required maxlength="255" />
          </label>
          <div v-if="user.role === 'student'" class="field-grid">
            <label>
              Idade
              <input v-model.number="profileForm.age" type="number" min="1" max="120" required />
            </label>
            <label>
              Peso (kg)
              <input v-model.number="profileForm.weight" type="number" min="20" max="500" step="0.1" required />
            </label>
            <label>
              Altura (cm)
              <input v-model.number="profileForm.height" type="number" min="50" max="250" step="0.1" required />
            </label>
          </div>
          <fieldset class="password-editor">
            <legend>Trocar senha (opcional)</legend>
            <label>
              Senha atual
              <input v-model="profileForm.currentPassword" type="password" autocomplete="current-password" />
            </label>
            <label>
              Nova senha
              <input v-model="profileForm.newPassword" type="password" autocomplete="new-password" minlength="8" />
            </label>
            <label>
              Confirmar nova senha
              <input v-model="profileForm.confirmPassword" type="password" autocomplete="new-password" minlength="8" />
            </label>
          </fieldset>
          <button class="button button-primary" :disabled="saving">
            {{ saving ? 'Salvando…' : 'Salvar alterações' }}
          </button>
        </form>
      </section>

      <template v-if="isTeacher">
        <section class="panel invite-panel">
          <div>
            <p class="eyebrow">VÍNCULO COM ALUNOS</p>
            <h2>Compartilhe seu código</h2>
            <p>O aluno informa este código na conta dele para se vincular a você.</p>
          </div>
          <code class="invite-code">{{ user.inviteCode }}</code>
        </section>

        <section class="panel">
          <div class="section-heading">
            <div>
              <p class="eyebrow">SUA TURMA</p>
              <h2>Alunos vinculados</h2>
            </div>
            <span class="count-pill">{{ relationship.students.length }}</span>
          </div>
          <p v-if="!relationship.students.length" class="empty-state">
            Ainda não há alunos. Compartilhe seu código para começar.
          </p>
          <ul v-else class="student-list">
            <li v-for="student in relationship.students" :key="student.id">
              <span class="avatar">{{ student.name.slice(0, 1).toUpperCase() }}</span>
              <span class="student-info">
                <strong>{{ student.name }}</strong>
                <span class="student-metrics">{{ studentMetrics(student) }}</span>
                <span v-if="!student.isActive" class="student-status">Inativo</span>
              </span>
              <button
                class="button button-outline student-status-button"
                type="button"
                :disabled="saving"
                @click="toggleStudentStatus(student)"
              >
                {{ student.isActive ? 'Inativar' : 'Ativar' }}
              </button>
            </li>
          </ul>
        </section>

        <section class="panel">
          <div class="section-heading">
            <div>
              <p class="eyebrow">CATÁLOGO</p>
              <h2>Exercícios cadastrados</h2>
            </div>
            <button
              class="button button-outline"
              type="button"
              :aria-expanded="isExerciseFormOpen"
              @click="isExerciseFormOpen = !isExerciseFormOpen"
            >
              {{ isExerciseFormOpen ? 'Fechar' : 'Novo exercício' }}
            </button>
          </div>
          <form v-if="isExerciseFormOpen" class="plan-form" @submit.prevent="submitLibraryExercise">
            <label>
              Nome do exercício
              <input v-model.trim="exerciseForm.name" placeholder="Ex.: Agachamento" required maxlength="120" />
            </label>
            <label>
              Instruções (opcional)
              <textarea
                v-model.trim="exerciseForm.instructions"
                rows="3"
                maxlength="4000"
                placeholder="Orientações de execução"
              />
            </label>
            <button class="button button-primary" :disabled="saving">
              {{ saving ? 'Salvando…' : 'Cadastrar exercício' }}
            </button>
          </form>
          <p v-if="!exerciseLibrary.length" class="empty-state">
            Cadastre exercícios e anexe os vídeos antes de montar os planos.
          </p>
          <article v-for="exercise in exerciseLibrary" :key="exercise.id" class="library-exercise">
            <div>
              <strong>{{ exercise.name }}</strong>
              <p v-if="exercise.instructions">{{ exercise.instructions }}</p>
            </div>
            <ExerciseVideo
              :exercise-id="exercise.id"
              :has-video="exercise.hasVideo"
              can-upload
              catalog-exercise
              @uploaded="videoUploaded"
            />
            <button
              class="text-button danger-text"
              type="button"
              :disabled="saving"
              @click="removeLibraryExercise(exercise)"
            >
              Excluir exercício
            </button>
          </article>
        </section>

        <section class="panel">
          <div class="section-heading plan-builder-heading">
            <div>
              <p class="eyebrow">MONTAGEM</p>
              <h2>Novo plano de treino</h2>
            </div>
            <button
              class="button button-outline"
              type="button"
              :aria-expanded="isPlanFormOpen"
              aria-controls="plan-builder-form"
              @click="isPlanFormOpen = !isPlanFormOpen"
            >
              {{ isPlanFormOpen ? 'Fechar' : 'Abrir' }}
            </button>
          </div>
          <form v-show="isPlanFormOpen" id="plan-builder-form" class="plan-form" @submit.prevent="submitPlan">
            <label>
              Nome do plano
              <input v-model.trim="draft.title" placeholder="Ex.: Iniciante - 3 dias" required maxlength="120" />
            </label>
            <label>
              Observações do plano
              <textarea v-model.trim="draft.description" rows="2" placeholder="Orientações gerais (opcional)" />
            </label>

            <fieldset v-for="(day, dayIndex) in draft.days" :key="dayIndex" class="day-editor">
              <div class="section-heading">
                <h3>Dia {{ dayIndex + 1 }}</h3>
                <button
                  v-if="draft.days.length > 1"
                  class="text-button danger-text"
                  type="button"
                  @click="removeDay(dayIndex)"
                >
                  Remover dia
                </button>
              </div>
              <label>
                Nome do dia
                <input v-model.trim="day.title" :placeholder="`Dia ${dayIndex + 1} - Ex.: Superior`" required maxlength="80" />
              </label>

              <div v-for="(exercise, exerciseIndex) in day.exercises" :key="exerciseIndex" class="exercise-editor">
                <div class="exercise-title-row">
                  <h4>Exercício {{ exerciseIndex + 1 }}</h4>
                  <button
                    v-if="day.exercises.length > 1"
                    class="text-button danger-text"
                    type="button"
                    @click="removeExercise(dayIndex, exerciseIndex)"
                  >
                    Remover
                  </button>
                </div>
                <label>
                  Exercício
                  <select v-model="exercise.libraryExerciseId" required>
                    <option value="" disabled>Selecione um exercício cadastrado</option>
                    <option v-for="item in exerciseLibrary" :key="item.id" :value="item.id">
                      {{ item.name }}
                    </option>
                  </select>
                </label>
                <div class="field-grid exercise-config">
                  <label>
                    Séries
                    <input v-model.number="exercise.sets" type="number" min="1" max="99" required />
                  </label>
                  <label>
                    Descanso (seg.)
                    <input v-model.number="exercise.restSeconds" type="number" min="0" max="3600" required />
                  </label>
                </div>
              </div>
              <button class="button button-outline" type="button" @click="addExercise(dayIndex)">
                + Adicionar exercício
              </button>
            </fieldset>

            <div class="form-actions">
              <button class="button button-outline" type="button" @click="addDay">+ Adicionar dia</button>
              <button class="button button-primary" :disabled="saving">
                {{ saving ? 'Salvando…' : 'Salvar plano' }}
              </button>
            </div>
          </form>
        </section>

        <section class="panel">
          <div class="section-heading">
            <div>
              <p class="eyebrow">PLANOS CRIADOS</p>
              <h2>Atribuir a um aluno</h2>
            </div>
          </div>
          <p v-if="!plans.length" class="empty-state">Seus planos salvos aparecerão aqui.</p>
          <article v-for="plan in plans" :key="plan.id" class="plan-card">
            <div class="plan-card-summary">
              <h3>{{ plan.title }}</h3>
              <p>{{ plan.days.length }} {{ plan.days.length === 1 ? 'dia' : 'dias' }}</p>
              <button
                v-if="!planHasAssignments(plan.id)"
                class="button button-outline delete-plan-button"
                type="button"
                :disabled="saving"
                @click="removePlan(plan)"
              >
                Excluir plano
              </button>
              <p v-else class="field-hint">Plano atribuído; não pode ser excluído.</p>
            </div>
            <div class="assign-controls">
              <select v-model="assignmentTargets[plan.id]" :disabled="!activeStudents.length">
                <option value="">Selecione um aluno</option>
                <option v-for="student in activeStudents" :key="student.id" :value="student.id">
                  {{ student.name }}
                </option>
              </select>
              <button
                class="button button-primary"
                :disabled="saving || !activeStudents.length"
                @click="assign(plan)"
              >
                Atribuir
              </button>
            </div>
            <details class="plan-exercises">
              <summary>Exercícios e vídeos</summary>
              <div v-for="(day, dayIndex) in plan.days" :key="day.id || dayIndex" class="workout-day">
                <h4>{{ day.title }}</h4>
                <div
                  v-for="(exercise, exerciseIndex) in day.exercises"
                  :key="exercise.id || exerciseIndex"
                  class="workout-exercise"
                >
                  <strong>{{ exercise.name }}</strong>
                  <ExerciseVideo
                    v-if="exercise.id"
                    :exercise-id="exercise.id"
                    :has-video="exercise.hasVideo || false"
                    :can-upload="false"
                  />
                </div>
              </div>
            </details>
          </article>
        </section>

        <section class="panel">
          <div class="section-heading">
            <div>
              <p class="eyebrow">ACOMPANHAMENTO</p>
              <h2>Dúvidas dos alunos</h2>
            </div>
          </div>
          <p v-if="!assignments.length" class="empty-state">
            As conversas dos treinos atribuídos aparecerão aqui.
          </p>
          <details v-for="assignment in assignments" :key="assignment.id" class="assignment-discussion">
            <summary>{{ assignment.studentName }} · {{ assignment.title }}</summary>
            <div v-for="(day, dayIndex) in assignment.days" :key="day.id || dayIndex" class="workout-day">
              <h4>{{ day.title }}</h4>
              <div
                v-for="(exercise, exerciseIndex) in day.exercises"
                :key="exercise.id || exerciseIndex"
                class="workout-exercise"
              >
                <strong>{{ exercise.name }}</strong>
                <ExerciseDiscussion
                  v-if="exercise.id"
                  :assignment-id="assignment.id"
                  :exercise-id="exercise.id"
                  :user-id="user.id"
                  :latest-message="latestRealtimeMessage"
                  @read="refreshUnreadMessages"
                />
              </div>
            </div>
          </details>
        </section>
      </template>

      <template v-else>
        <section v-if="relationship.teacher" class="panel linked-panel">
          <div>
            <p class="eyebrow">SEU PROFESSOR</p>
            <h2>{{ relationship.teacher.name }}</h2>
          </div>
          <span class="linked-badge" :class="{ 'inactive-badge': !relationship.teacher.isActive }">
            {{ relationship.teacher.isActive ? 'Vinculado' : 'Acesso inativo' }}
          </span>
        </section>

        <form v-else class="panel connect-panel" @submit.prevent="connectToTeacher">
          <p class="eyebrow">PRIMEIRO PASSO</p>
          <h2>Vincule-se ao professor</h2>
          <p>Peça o código ao professor e informe abaixo. O vínculo será criado na hora.</p>
          <div class="connect-controls">
            <input v-model.trim="inviteCode" placeholder="Código do professor" required maxlength="32" />
            <button class="button button-primary" :disabled="saving">
              {{ saving ? 'Vinculando…' : 'Vincular' }}
            </button>
          </div>
        </form>

        <section class="panel">
          <div class="section-heading">
            <div>
              <p class="eyebrow">SEU PROGRAMA</p>
              <h2>Treinos atribuídos</h2>
            </div>
          </div>
          <p v-if="!plans.length" class="empty-state">
            {{
              relationship.teacher && !relationship.teacher.isActive
                ? 'Seu acesso aos treinos foi inativado pelo professor.'
                : relationship.teacher
                  ? 'Seu professor ainda não atribuiu um plano.'
                  : 'Vincule-se ao professor para receber seus treinos.'
            }}
          </p>
          <article v-for="plan in plans" :key="plan.id" class="student-plan">
            <div class="student-plan-heading">
              <div>
                <h3>{{ plan.title }}</h3>
                <p v-if="plan.teacherName">Com {{ plan.teacherName }}</p>
                <p v-if="plan.description">{{ plan.description }}</p>
              </div>
              <span class="count-pill">{{ plan.days.length }} {{ plan.days.length === 1 ? 'dia' : 'dias' }}</span>
            </div>
            <div v-for="(day, dayIndex) in plan.days" :key="day.id || dayIndex" class="workout-day">
              <h4>{{ day.title }}</h4>
              <div v-for="(exercise, exerciseIndex) in day.exercises" :key="exercise.id || exerciseIndex" class="workout-exercise">
                <div>
                  <strong>{{ exercise.name }}</strong>
                  <p>{{ exercise.sets }} séries · {{ exercise.restSeconds ?? 0 }}s descanso</p>
                  <p v-if="exercise.instructions">{{ exercise.instructions }}</p>
                  <ExerciseVideo
                    v-if="exercise.id"
                    :exercise-id="exercise.id"
                    :has-video="exercise.hasVideo || false"
                    :can-upload="false"
                  />
                  <ExerciseDiscussion
                    v-if="exercise.id"
                    :assignment-id="plan.id"
                    :exercise-id="exercise.id"
                    :user-id="user.id"
                    :latest-message="latestRealtimeMessage"
                    @read="refreshUnreadMessages"
                  />
                </div>
              </div>
            </div>
          </article>
        </section>
      </template>
    </section>

    <footer class="footer-note">Feito para acompanhar você, treino após treino.</footer>
  </main>
</template>
