<script setup lang="ts">
import { ref, watch } from 'vue'
import { getExerciseMessages, sendExerciseMessage } from '../services/api'
import type { DiscussionMessage, NewMessageEvent } from '../types'

const props = defineProps<{
  assignmentId: string
  exerciseId: string
  userId: string
  latestMessage: NewMessageEvent | null
}>()
const emit = defineEmits<{ (event: 'read'): void }>()

const messages = ref<DiscussionMessage[]>([])
const draft = ref('')
const loading = ref(false)
const sending = ref(false)
const errorMessage = ref('')
const isOpen = ref(false)

async function loadMessages() {
  errorMessage.value = ''
  loading.value = true
  try {
    const result = await getExerciseMessages(props.assignmentId, props.exerciseId)
    messages.value = result.messages
    emit('read')
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Não foi possível carregar as mensagens.'
  } finally {
    loading.value = false
  }
}

function handleToggle(event: Event) {
  isOpen.value = (event.currentTarget as HTMLDetailsElement).open
  if (isOpen.value) void loadMessages()
}

async function submitMessage() {
  const message = draft.value.trim()
  if (!message) return

  errorMessage.value = ''
  sending.value = true
  try {
    const result = await sendExerciseMessage(props.assignmentId, props.exerciseId, message)
    messages.value.push(result.message)
    draft.value = ''
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Não foi possível enviar a mensagem.'
  } finally {
    sending.value = false
  }
}

watch(() => props.latestMessage, (event) => {
  if (
    event
    && isOpen.value
    && event.assignmentId === props.assignmentId
    && event.exerciseId === props.exerciseId
  ) {
    void loadMessages()
  }
})

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value))
}
</script>

<template>
  <details
    :id="`discussion-${assignmentId}-${exerciseId}`"
    class="discussion"
    @toggle="handleToggle"
  >
    <summary>Dúvidas e mensagens <span>{{ messages.length }}</span></summary>
    <div class="discussion-content">
      <button class="text-button refresh-messages" type="button" :disabled="loading" @click="loadMessages">
        {{ loading ? 'Atualizando…' : 'Atualizar conversa' }}
      </button>
      <p v-if="loading" class="field-hint">Carregando conversa…</p>
      <p v-else-if="!messages.length" class="field-hint">Ainda não há mensagens neste exercício.</p>
      <ol v-else class="message-list" aria-live="polite">
        <li
          v-for="message in messages"
          :key="message.id"
          class="message-item"
          :class="{ 'message-own': message.senderId === userId }"
        >
          <div class="message-meta">
            <strong>{{ message.senderName }}</strong>
            <time :datetime="message.createdAt">{{ formatDate(message.createdAt) }}</time>
          </div>
          <p>{{ message.message }}</p>
        </li>
      </ol>
      <form class="message-form" @submit.prevent="submitMessage">
        <label>
          Escreva sua mensagem
          <textarea
            v-model="draft"
            rows="2"
            maxlength="2000"
            required
            placeholder="Digite uma dúvida ou orientação…"
          />
        </label>
        <button class="button button-primary" :disabled="sending || !draft.trim()">
          {{ sending ? 'Enviando…' : 'Enviar' }}
        </button>
      </form>
      <p v-if="errorMessage" class="error compact-error" role="alert">{{ errorMessage }}</p>
    </div>
  </details>
</template>
