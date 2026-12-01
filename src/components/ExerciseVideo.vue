<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  getExerciseVideoUrl,
  getLibraryExerciseVideoUrl,
  uploadLibraryExerciseVideo,
} from '../services/api'

const props = defineProps<{
  exerciseId: string
  hasVideo: boolean
  canUpload: boolean
  catalogExercise?: boolean
}>()
const emit = defineEmits<{ uploaded: [] }>()

const videoUrl = ref('')
const errorMessage = ref('')
const loading = ref(false)
const justUploaded = ref(false)
const videoAvailable = computed(() => props.hasVideo || justUploaded.value)

function releaseVideo() {
  if (videoUrl.value) URL.revokeObjectURL(videoUrl.value)
  videoUrl.value = ''
}

async function toggleVideo() {
  errorMessage.value = ''
  if (videoUrl.value) {
    releaseVideo()
    return
  }

  loading.value = true
  try {
    videoUrl.value = props.catalogExercise
      ? await getLibraryExerciseVideoUrl(props.exerciseId)
      : await getExerciseVideoUrl(props.exerciseId)
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Não foi possível carregar o vídeo.'
  } finally {
    loading.value = false
  }
}

async function handleUpload(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  errorMessage.value = ''
  if (file.size > 100 * 1024 * 1024) {
    errorMessage.value = 'O vídeo deve ter no máximo 100 MB.'
    return
  }

  loading.value = true
  try {
    await uploadLibraryExerciseVideo(props.exerciseId, file)
    justUploaded.value = true
    releaseVideo()
    emit('uploaded')
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Não foi possível enviar o vídeo.'
  } finally {
    loading.value = false
  }
}

onBeforeUnmount(releaseVideo)
</script>

<template>
  <div class="exercise-video">
    <div class="video-actions">
      <button
        v-if="videoAvailable"
        class="button button-outline"
        type="button"
        :disabled="loading"
        @click="toggleVideo"
      >
        {{ loading ? 'Carregando…' : videoUrl ? 'Fechar vídeo' : 'Assistir vídeo' }}
      </button>
      <label v-if="canUpload" class="button button-quiet upload-label">
        {{ loading ? 'Enviando…' : videoAvailable ? 'Trocar vídeo' : 'Adicionar vídeo' }}
        <input
          type="file"
          accept="video/mp4,video/webm,video/quicktime"
          :disabled="loading"
          @change="handleUpload"
        />
      </label>
    </div>
    <video v-if="videoUrl" :src="videoUrl" controls playsinline preload="metadata" />
    <p v-if="errorMessage" class="error compact-error" role="alert">{{ errorMessage }}</p>
    <p v-if="canUpload" class="field-hint">MP4, WebM ou MOV; máximo de 100 MB.</p>
  </div>
</template>
