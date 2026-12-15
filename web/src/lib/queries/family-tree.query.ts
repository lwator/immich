import { asMutation, queryClient } from '#lib/queries/client.ts';
import {
  claimFamilyTree,
  createFamilyTree,
  createFamilyTreeMember,
  createFamilyTreeRelation,
  createFriendCircle,
  deleteFamilyTree,
  deleteFamilyTreeMember,
  deleteFamilyTreeRelation,
  deleteFriendCircle,
  getFamilyTree,
  isHttpError,
  updateFamilyTreeMember,
  updateFamilyTreeOwner,
  updateFriendCircle,
  type FamilyTreeResponseDto,
} from '@immich/sdk';
import { queryOptions } from '@tanstack/svelte-query';

export const familyTreeQueryKey = ['family-tree'] as const;

export const getFamilyTreeQuery = () =>
  queryOptions({
    queryKey: familyTreeQueryKey,
    queryFn: async ({ signal }): Promise<FamilyTreeResponseDto | null> => {
      try {
        return await getFamilyTree({ signal });
      } catch (error) {
        if (isHttpError(error) && error.status === 404) {
          return null;
        }
        throw error;
      }
    },
  });

const setFamilyTree = (tree: FamilyTreeResponseDto | null) => queryClient.setQueryData(familyTreeQueryKey, tree);

export const createFamilyTreeMutation = () =>
  asMutation(createFamilyTree, {
    onSuccess: setFamilyTree,
    meta: { error: { toast: 'errors.unable_to_create_family_tree' } },
  });

export const deleteFamilyTreeMutation = () =>
  asMutation(deleteFamilyTree, {
    onSuccess: () => setFamilyTree(null),
    meta: { success: { toast: 'family_tree_deleted' }, error: { toast: 'errors.unable_to_delete_family_tree' } },
  });

export const claimFamilyTreeMutation = () =>
  asMutation(claimFamilyTree, {
    onSuccess: setFamilyTree,
    meta: { success: { toast: 'family_tree_claimed' }, error: { toast: 'errors.unable_to_update_family_tree' } },
  });

export const updateFamilyTreeOwnerMutation = () =>
  asMutation(updateFamilyTreeOwner, {
    onSuccess: setFamilyTree,
    meta: { success: { toast: 'family_tree_editor_changed' }, error: { toast: 'errors.unable_to_update_family_tree' } },
  });

export const createFamilyTreeMemberMutation = () =>
  asMutation(createFamilyTreeMember, {
    onSuccess: setFamilyTree,
    meta: { error: { toast: 'errors.unable_to_update_family_tree' } },
  });

export const updateFamilyTreeMemberMutation = () =>
  asMutation(updateFamilyTreeMember, {
    onSuccess: setFamilyTree,
    meta: { error: { toast: 'errors.unable_to_update_family_tree' } },
  });

export const deleteFamilyTreeMemberMutation = () =>
  asMutation(deleteFamilyTreeMember, {
    onSuccess: setFamilyTree,
    meta: { error: { toast: 'errors.unable_to_update_family_tree' } },
  });

export const createFamilyTreeRelationMutation = () =>
  asMutation(createFamilyTreeRelation, {
    onSuccess: setFamilyTree,
    meta: { error: { toast: 'errors.unable_to_update_family_tree' } },
  });

export const deleteFamilyTreeRelationMutation = () =>
  asMutation(deleteFamilyTreeRelation, {
    onSuccess: setFamilyTree,
    meta: { error: { toast: 'errors.unable_to_update_family_tree' } },
  });

export const createFriendCircleMutation = () =>
  asMutation(createFriendCircle, {
    onSuccess: setFamilyTree,
    meta: { error: { toast: 'errors.unable_to_update_friend_circle' } },
  });

export const updateFriendCircleMutation = () =>
  asMutation(updateFriendCircle, {
    onSuccess: setFamilyTree,
    meta: { error: { toast: 'errors.unable_to_update_friend_circle' } },
  });

export const deleteFriendCircleMutation = () =>
  asMutation(deleteFriendCircle, {
    onSuccess: setFamilyTree,
    meta: { error: { toast: 'errors.unable_to_update_friend_circle' } },
  });
