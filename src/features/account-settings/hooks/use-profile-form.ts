import { useQueryClient } from '@tanstack/react-query'
import { useBlocker } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { useToast } from '@/components/ui/toast'
import {
  prepareProfilePhoto,
  type PhotoPreparationFailure,
  type ProfilePhotoPreview,
} from '@/features/account-settings/domain/profile-photo'
import {
  createProfileDraft,
  isProfileDraftDirty,
  resolveProfileDraft,
  type ProfileDraft,
} from '@/features/account-settings/domain/profile-form'
import { accountProfileQueryKey } from '@/features/account-settings/hooks/use-account-profile'
import { validateFullName, type AccountProfile, type AvatarReference } from '@/schemas/account'
import {
  AccountUnavailableError,
  AccountUpdateError,
  type AccountService,
} from '@/services/account'
import { serverAccountService } from '@/services/account-client'
import { useSessionStore } from '@/stores/session'

export type PhotoFailure = 'unsupported' | 'prepare'

export interface ProfileFormController {
  fullName: string
  setFullName: (value: string) => void
  avatar: AvatarReference | null
  preview: ProfilePhotoPreview | null
  photoFailure: PhotoFailure | null
  photoErrorMessage: string | null
  isPhotoPreparing: boolean
  nameError: string | undefined
  isDirty: boolean
  isSaving: boolean
  canSave: boolean
  saveError: string | null
  statusMessage: string
  nameInputRef: RefObject<HTMLInputElement | null>
  handlePhotoFile: (file: File) => Promise<void>
  cancelPreview: () => void
  applyPhoto: () => void
  removePhoto: () => void
  save: () => Promise<void>
  isNavigationBlocked: boolean
  discardAndContinue: () => void
  keepEditing: () => void
}

const PHOTO_MESSAGES: Record<PhotoFailure, string> = {
  unsupported: 'Unsupported file type. Choose a JPG, PNG, or WebP image.',
  prepare: "Couldn't prepare that photo. Your previous photo was kept.",
}

function toPhotoFailure(reason: PhotoPreparationFailure): PhotoFailure {
  return reason === 'unsupported' ? 'unsupported' : 'prepare'
}

/**
 * Staged profile policy: selecting a file only creates a preview. Apply photo
 * writes the validated avatar into the draft; Save changes commits the name and
 * avatar together. The form is disabled while a save is pending, which keeps
 * concurrent-save reconciliation simple and prevents older results from
 * clobbering newer input.
 */
export function useProfileForm(
  profile: AccountProfile,
  accountService: AccountService = serverAccountService,
): ProfileFormController {
  const queryClient = useQueryClient()
  const toast = useToast()
  const syncAccountProfile = useSessionStore((state) => state.syncAccountProfile)
  const clearSession = useSessionStore((state) => state.clearSession)

  const [committed, setCommitted] = useState<AccountProfile>(profile)
  const [draft, setDraft] = useState<ProfileDraft>(() => createProfileDraft(profile))
  const [preview, setPreview] = useState<ProfilePhotoPreview | null>(null)
  const [photoFailure, setPhotoFailure] = useState<PhotoFailure | null>(null)
  const [isPhotoPreparing, setIsPhotoPreparing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [nameTouched, setNameTouched] = useState(false)
  const [attemptedSave, setAttemptedSave] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')

  const nameInputRef = useRef<HTMLInputElement | null>(null)
  const photoRequestRef = useRef(0)

  const validation = validateFullName(draft.fullName)
  const isDirty = isProfileDraftDirty(draft, committed) || preview !== null
  const nameError = !validation.ok && (nameTouched || attemptedSave) ? validation.error : undefined
  const canSave = isDirty && validation.ok && preview === null && !isSaving && !isPhotoPreparing

  const dirtyRef = useRef(isDirty)

  const shouldBlockFn = useCallback(() => {
    return dirtyRef.current && useSessionStore.getState().status === 'authenticated'
  }, [])
  const enableBeforeUnload = useCallback(() => dirtyRef.current, [])

  const blocker = useBlocker({
    shouldBlockFn,
    enableBeforeUnload,
    withResolver: true,
  })
  const blockerRef = useRef(blocker)

  useEffect(() => {
    dirtyRef.current = isDirty
  }, [isDirty])

  useEffect(() => {
    blockerRef.current = blocker
  }, [blocker])

  const handlePhotoFile = useCallback(async (file: File) => {
    const requestId = photoRequestRef.current + 1
    photoRequestRef.current = requestId
    setPhotoFailure(null)
    setIsPhotoPreparing(true)
    try {
      const result = await prepareProfilePhoto(file)
      if (photoRequestRef.current !== requestId) {
        return
      }
      if (!result.ok) {
        setPreview(null)
        setPhotoFailure(toPhotoFailure(result.reason))
        return
      }
      setPreview({ fileName: file.name, avatar: result.avatar })
    } catch {
      if (photoRequestRef.current === requestId) {
        setPreview(null)
        setPhotoFailure('prepare')
      }
    } finally {
      if (photoRequestRef.current === requestId) {
        setIsPhotoPreparing(false)
      }
    }
  }, [])

  const cancelPreview = useCallback(() => {
    setPreview(null)
    setPhotoFailure(null)
  }, [])

  const applyPhoto = useCallback(() => {
    setDraft((current) => {
      if (!preview) {
        return current
      }
      return { ...current, avatar: preview.avatar }
    })
    setPreview(null)
    setPhotoFailure(null)
  }, [preview])

  const removePhoto = useCallback(() => {
    setDraft((current) => ({ ...current, avatar: null }))
    setPreview(null)
    setPhotoFailure(null)
  }, [])

  const save = useCallback(async () => {
    const resolved = resolveProfileDraft(draft)
    if (!resolved.ok) {
      setAttemptedSave(true)
      return
    }
    if (!isDirty || preview !== null || isSaving || isPhotoPreparing) {
      return
    }

    setIsSaving(true)
    setSaveError(null)
    setStatusMessage('Saving profile changes.')
    try {
      const updated = await accountService.updateProfile({
        accountId: committed.id,
        fullName: resolved.fullName,
        avatar: resolved.avatar,
        expectedUpdatedAt: committed.updatedAt,
        expectedRevision: committed.revision,
      })

      syncAccountProfile(updated)
      setCommitted(updated)
      setDraft(createProfileDraft(updated))
      setPreview(null)
      setPhotoFailure(null)
      setNameTouched(false)
      setAttemptedSave(false)
      setStatusMessage('Profile updated.')
      queryClient.setQueryData(accountProfileQueryKey(updated.id), updated)
      toast.add({ title: 'Profile updated', timeout: 5000 })
      if (blockerRef.current?.status === 'blocked') {
        blockerRef.current.proceed()
      }
    } catch (error) {
      if (error instanceof AccountUnavailableError && error.reason === 'missing-session') {
        clearSession()
        return
      }
      const message =
        error instanceof AccountUpdateError && error.reason === 'stale-account'
          ? 'Your profile changed elsewhere. Reload the page before saving again.'
          : "Couldn't update your profile."
      setSaveError(message)
      setStatusMessage(message)
      toast.add({ type: 'error', title: message, timeout: 6000 })
    } finally {
      setIsSaving(false)
    }
  }, [
    accountService,
    clearSession,
    committed,
    draft,
    isDirty,
    isPhotoPreparing,
    isSaving,
    preview,
    queryClient,
    syncAccountProfile,
    toast,
  ])

  const discardAndContinue = useCallback(() => {
    if (isSaving) {
      return
    }
    setDraft(createProfileDraft(committed))
    setPreview(null)
    setPhotoFailure(null)
    setSaveError(null)
    setNameTouched(false)
    setAttemptedSave(false)
    setStatusMessage('')
    if (blocker.status === 'blocked') {
      blocker.proceed()
    }
  }, [blocker, committed, isSaving])

  const keepEditing = useCallback(() => {
    if (blocker.status === 'blocked') {
      blocker.reset()
    }
    window.setTimeout(() => {
      nameInputRef.current?.focus()
    }, 0)
  }, [blocker])

  return {
    fullName: draft.fullName,
    setFullName: (value: string) => {
      setDraft((current) => ({ ...current, fullName: value }))
      setNameTouched(true)
    },
    avatar: draft.avatar,
    preview,
    photoFailure,
    photoErrorMessage: photoFailure ? PHOTO_MESSAGES[photoFailure] : null,
    isPhotoPreparing,
    nameError,
    isDirty,
    isSaving,
    canSave,
    saveError,
    statusMessage,
    nameInputRef,
    handlePhotoFile,
    cancelPreview,
    applyPhoto,
    removePhoto,
    save,
    isNavigationBlocked: blocker.status === 'blocked',
    discardAndContinue,
    keepEditing,
  }
}
