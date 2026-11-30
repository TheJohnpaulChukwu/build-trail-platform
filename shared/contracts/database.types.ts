
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {

  "public": {
          Tables: {
            "asset_versions": {
                  Row: {
                    "asset_id": string,"bytes": number,"course_id": string,"media_type": string,"purpose": string,"sha256": string,"storage_path": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"bytes": number,"course_id": string,"media_type": string,"purpose": string,"sha256": string,"storage_path": string,"version_id": string
                  }
                  Update: {
                    "asset_id"?: string,"bytes"?: number,"course_id"?: string,"media_type"?: string,"purpose"?: string,"sha256"?: string,"storage_path"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "asset_versions_course_id_version_id_fkey"
      columns: ["course_id","version_id"]
isOneToOne: false
      referencedRelation: "course_versions"
      referencedColumns: ["course_id","id"]
    }
                  ]
                },"checklist_answers": {
                  Row: {
                    "checked": boolean,"course_id": string,"item_id": string,"kind": string,"lesson_id": string,"revision": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked": boolean,"course_id": string,"item_id": string,"kind"?: string,"lesson_id": string,"revision"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "checked"?: boolean,"course_id"?: string,"item_id"?: string,"kind"?: string,"lesson_id"?: string,"revision"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checklist_answers_course_id_lesson_id_item_id_kind_fkey"
      columns: ["course_id","lesson_id","item_id","kind"]
isOneToOne: false
      referencedRelation: "item_identities"
      referencedColumns: ["course_id","lesson_id","item_id","kind"]
    },{
      foreignKeyName: "checklist_answers_user_id_course_id_fkey"
      columns: ["user_id","course_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["user_id","course_id"]
    }
                  ]
                },"course_routes": {
                  Row: {
                    "course_id": string,"is_canonical": boolean,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"is_canonical"?: boolean,"slug": string
                  }
                  Update: {
                    "course_id"?: string,"is_canonical"?: boolean,"slug"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_routes_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                },"course_versions": {
                  Row: {
                    "course_id": string,"created_at": string,"id": string,"language": string,"manifest_hash": string,"metadata": NonNullable<Json>,"prerequisites": NonNullable<Json>,"published_at": string | null,"renderer_schema_version": number,"schema_version": number,"source_hash": string,"state": string,"summary": string,"title": string,"version_label": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"created_at"?: string,"id"?: string,"language": string,"manifest_hash": string,"metadata"?: NonNullable<Json>,"prerequisites"?: NonNullable<Json>,"published_at"?: string | null,"renderer_schema_version"?: number,"schema_version"?: number,"source_hash": string,"state"?: string,"summary": string,"title": string,"version_label": string
                  }
                  Update: {
                    "course_id"?: string,"created_at"?: string,"id"?: string,"language"?: string,"manifest_hash"?: string,"metadata"?: NonNullable<Json>,"prerequisites"?: NonNullable<Json>,"published_at"?: string | null,"renderer_schema_version"?: number,"schema_version"?: number,"source_hash"?: string,"state"?: string,"summary"?: string,"title"?: string,"version_label"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_versions_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                },"courses": {
                  Row: {
                    "active_version_id": string | null,"created_at": string,"id": string,"slug": string,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active_version_id"?: string | null,"created_at"?: string,"id"?: string,"slug": string,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "active_version_id"?: string | null,"created_at"?: string,"id"?: string,"slug"?: string,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "courses_active_version_fk"
      columns: ["id","active_version_id"]
isOneToOne: false
      referencedRelation: "course_versions"
      referencedColumns: ["course_id","id"]
    }
                  ]
                },"enrollments": {
                  Row: {
                    "course_id": string,"expanded_milestone_ids": (string)[],"last_activity_at": string | null,"last_lesson_id": string | null,"last_section_id": string | null,"last_section_kind": string,"navigation_revision": number,"pinned_version_id": string,"user_id": string,"workspace_epoch": number,"workspace_revision": number
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"expanded_milestone_ids"?: (string)[],"last_activity_at"?: string | null,"last_lesson_id"?: string | null,"last_section_id"?: string | null,"last_section_kind"?: string,"navigation_revision"?: number,"pinned_version_id": string,"user_id": string,"workspace_epoch"?: number,"workspace_revision"?: number
                  }
                  Update: {
                    "course_id"?: string,"expanded_milestone_ids"?: (string)[],"last_activity_at"?: string | null,"last_lesson_id"?: string | null,"last_section_id"?: string | null,"last_section_kind"?: string,"navigation_revision"?: number,"pinned_version_id"?: string,"user_id"?: string,"workspace_epoch"?: number,"workspace_revision"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "enrollments_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_course_id_pinned_version_id_fkey"
      columns: ["course_id","pinned_version_id"]
isOneToOne: false
      referencedRelation: "course_versions"
      referencedColumns: ["course_id","id"]
    },{
      foreignKeyName: "enrollments_course_id_pinned_version_id_last_lesson_id_fkey"
      columns: ["course_id","pinned_version_id","last_lesson_id"]
isOneToOne: false
      referencedRelation: "lesson_versions"
      referencedColumns: ["course_id","version_id","lesson_id"]
    },{
      foreignKeyName: "enrollments_course_id_pinned_version_id_last_lesson_id_las_fkey"
      columns: ["course_id","pinned_version_id","last_lesson_id","last_section_id","last_section_kind"]
isOneToOne: false
      referencedRelation: "item_versions"
      referencedColumns: ["course_id","version_id","lesson_id","item_id","kind"]
    }
                  ]
                },"item_identities": {
                  Row: {
                    "course_id": string,"item_id": string,"kind": string,"lesson_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"item_id": string,"kind": string,"lesson_id": string
                  }
                  Update: {
                    "course_id"?: string,"item_id"?: string,"kind"?: string,"lesson_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_identities_course_id_lesson_id_fkey"
      columns: ["course_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lesson_identities"
      referencedColumns: ["course_id","lesson_id"]
    }
                  ]
                },"item_versions": {
                  Row: {
                    "anchor": string | null,"course_id": string,"item_id": string,"kind": string,"label": string,"lesson_id": string,"position": number,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "anchor"?: string | null,"course_id": string,"item_id": string,"kind": string,"label": string,"lesson_id": string,"position": number,"version_id": string
                  }
                  Update: {
                    "anchor"?: string | null,"course_id"?: string,"item_id"?: string,"kind"?: string,"label"?: string,"lesson_id"?: string,"position"?: number,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_versions_course_id_lesson_id_item_id_kind_fkey"
      columns: ["course_id","lesson_id","item_id","kind"]
isOneToOne: false
      referencedRelation: "item_identities"
      referencedColumns: ["course_id","lesson_id","item_id","kind"]
    },{
      foreignKeyName: "item_versions_course_id_version_id_lesson_id_fkey"
      columns: ["course_id","version_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lesson_versions"
      referencedColumns: ["course_id","version_id","lesson_id"]
    }
                  ]
                },"lesson_evidence": {
                  Row: {
                    "body": string,"course_id": string,"lesson_id": string,"revision": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"course_id": string,"lesson_id": string,"revision"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"course_id"?: string,"lesson_id"?: string,"revision"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_evidence_course_id_lesson_id_fkey"
      columns: ["course_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lesson_identities"
      referencedColumns: ["course_id","lesson_id"]
    },{
      foreignKeyName: "lesson_evidence_user_id_course_id_fkey"
      columns: ["user_id","course_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["user_id","course_id"]
    }
                  ]
                },"lesson_identities": {
                  Row: {
                    "course_id": string,"lesson_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"lesson_id": string
                  }
                  Update: {
                    "course_id"?: string,"lesson_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_identities_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                },"lesson_notes": {
                  Row: {
                    "body": string,"course_id": string,"lesson_id": string,"revision": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"course_id": string,"lesson_id": string,"revision"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"course_id"?: string,"lesson_id"?: string,"revision"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_notes_course_id_lesson_id_fkey"
      columns: ["course_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lesson_identities"
      referencedColumns: ["course_id","lesson_id"]
    },{
      foreignKeyName: "lesson_notes_user_id_course_id_fkey"
      columns: ["user_id","course_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["user_id","course_id"]
    }
                  ]
                },"lesson_progress": {
                  Row: {
                    "completed_at": string | null,"completed_version_id": string | null,"course_id": string,"lesson_id": string,"needs_review": boolean,"revision": number,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"completed_version_id"?: string | null,"course_id": string,"lesson_id": string,"needs_review"?: boolean,"revision"?: number,"status"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"completed_version_id"?: string | null,"course_id"?: string,"lesson_id"?: string,"needs_review"?: boolean,"revision"?: number,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_progress_course_id_completed_version_id_lesson_id_fkey"
      columns: ["course_id","completed_version_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lesson_versions"
      referencedColumns: ["course_id","version_id","lesson_id"]
    },{
      foreignKeyName: "lesson_progress_course_id_lesson_id_fkey"
      columns: ["course_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lesson_identities"
      referencedColumns: ["course_id","lesson_id"]
    },{
      foreignKeyName: "lesson_progress_user_id_course_id_fkey"
      columns: ["user_id","course_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["user_id","course_id"]
    }
                  ]
                },"lesson_routes": {
                  Row: {
                    "course_id": string,"lesson_id": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"lesson_id": string,"slug": string
                  }
                  Update: {
                    "course_id"?: string,"lesson_id"?: string,"slug"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_routes_course_id_lesson_id_fkey"
      columns: ["course_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lesson_identities"
      referencedColumns: ["course_id","lesson_id"]
    }
                  ]
                },"lesson_versions": {
                  Row: {
                    "ast_hash": string,"ast_schema_version": number,"body_markdown": string,"canonical_ast": NonNullable<Json>,"content_hash": string,"course_id": string,"lesson_id": string,"milestone_id": string,"position": number,"required": boolean,"section_mapping": NonNullable<Json>,"slug": string,"title": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ast_hash": string,"ast_schema_version"?: number,"body_markdown": string,"canonical_ast": NonNullable<Json>,"content_hash": string,"course_id": string,"lesson_id": string,"milestone_id": string,"position": number,"required": boolean,"section_mapping": NonNullable<Json>,"slug": string,"title": string,"version_id": string
                  }
                  Update: {
                    "ast_hash"?: string,"ast_schema_version"?: number,"body_markdown"?: string,"canonical_ast"?: NonNullable<Json>,"content_hash"?: string,"course_id"?: string,"lesson_id"?: string,"milestone_id"?: string,"position"?: number,"required"?: boolean,"section_mapping"?: NonNullable<Json>,"slug"?: string,"title"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_versions_course_id_lesson_id_fkey"
      columns: ["course_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lesson_identities"
      referencedColumns: ["course_id","lesson_id"]
    },{
      foreignKeyName: "lesson_versions_course_id_version_id_fkey"
      columns: ["course_id","version_id"]
isOneToOne: false
      referencedRelation: "course_versions"
      referencedColumns: ["course_id","id"]
    },{
      foreignKeyName: "lesson_versions_course_id_version_id_milestone_id_fkey"
      columns: ["course_id","version_id","milestone_id"]
isOneToOne: false
      referencedRelation: "milestone_versions"
      referencedColumns: ["course_id","version_id","milestone_id"]
    }
                  ]
                },"milestone_versions": {
                  Row: {
                    "course_id": string,"milestone_id": string,"position": number,"title": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"milestone_id": string,"position": number,"title": string,"version_id": string
                  }
                  Update: {
                    "course_id"?: string,"milestone_id"?: string,"position"?: number,"title"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "milestone_versions_course_id_version_id_fkey"
      columns: ["course_id","version_id"]
isOneToOne: false
      referencedRelation: "course_versions"
      referencedColumns: ["course_id","id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "account_state": string,"created_at": string,"display_name": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_state"?: string,"created_at"?: string,"display_name"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "account_state"?: string,"created_at"?: string,"display_name"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [

                  ]
                },"reference_versions": {
                  Row: {
                    "anchors": NonNullable<Json>,"ast_hash": string,"ast_schema_version": number,"body_markdown": string,"canonical_ast": NonNullable<Json>,"content_hash": string,"course_id": string,"reference_id": string,"slug": string,"title": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "anchors"?: NonNullable<Json>,"ast_hash": string,"ast_schema_version"?: number,"body_markdown": string,"canonical_ast": NonNullable<Json>,"content_hash": string,"course_id": string,"reference_id": string,"slug": string,"title": string,"version_id": string
                  }
                  Update: {
                    "anchors"?: NonNullable<Json>,"ast_hash"?: string,"ast_schema_version"?: number,"body_markdown"?: string,"canonical_ast"?: NonNullable<Json>,"content_hash"?: string,"course_id"?: string,"reference_id"?: string,"slug"?: string,"title"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reference_versions_course_id_version_id_fkey"
      columns: ["course_id","version_id"]
isOneToOne: false
      referencedRelation: "course_versions"
      referencedColumns: ["course_id","id"]
    }
                  ]
                },"reflection_answers": {
                  Row: {
                    "body": string,"course_id": string,"item_id": string,"kind": string,"lesson_id": string,"revision": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"course_id": string,"item_id": string,"kind"?: string,"lesson_id": string,"revision"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"course_id"?: string,"item_id"?: string,"kind"?: string,"lesson_id"?: string,"revision"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reflection_answers_course_id_lesson_id_item_id_kind_fkey"
      columns: ["course_id","lesson_id","item_id","kind"]
isOneToOne: false
      referencedRelation: "item_identities"
      referencedColumns: ["course_id","lesson_id","item_id","kind"]
    },{
      foreignKeyName: "reflection_answers_user_id_course_id_fkey"
      columns: ["user_id","course_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["user_id","course_id"]
    }
                  ]
                },"search_documents": {
                  Row: {
                    "course_id": string,"document_id": string,"kind": string,"lesson_id": string | null,"plain_text": string,"reference_id": string | null,"section_id": string | null,"section_kind": string,"title": string,"version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"document_id": string,"kind": string,"lesson_id"?: string | null,"plain_text": string,"reference_id"?: string | null,"section_id"?: string | null,"section_kind"?: string,"title": string,"version_id": string
                  }
                  Update: {
                    "course_id"?: string,"document_id"?: string,"kind"?: string,"lesson_id"?: string | null,"plain_text"?: string,"reference_id"?: string | null,"section_id"?: string | null,"section_kind"?: string,"title"?: string,"version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "search_documents_course_id_version_id_fkey"
      columns: ["course_id","version_id"]
isOneToOne: false
      referencedRelation: "course_versions"
      referencedColumns: ["course_id","id"]
    },{
      foreignKeyName: "search_documents_course_id_version_id_lesson_id_fkey"
      columns: ["course_id","version_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lesson_versions"
      referencedColumns: ["course_id","version_id","lesson_id"]
    },{
      foreignKeyName: "search_documents_course_id_version_id_lesson_id_section_id_fkey"
      columns: ["course_id","version_id","lesson_id","section_id","section_kind"]
isOneToOne: false
      referencedRelation: "item_versions"
      referencedColumns: ["course_id","version_id","lesson_id","item_id","kind"]
    },{
      foreignKeyName: "search_documents_course_id_version_id_reference_id_fkey"
      columns: ["course_id","version_id","reference_id"]
isOneToOne: false
      referencedRelation: "reference_versions"
      referencedColumns: ["course_id","version_id","reference_id"]
    }
                  ]
                },"user_preferences": {
                  Row: {
                    "focus": boolean,"reading_font": string,"reading_size": string,"revision": number,"theme": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "focus"?: boolean,"reading_font"?: string,"reading_size"?: string,"revision"?: number,"theme"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "focus"?: boolean,"reading_font"?: string,"reading_size"?: string,"revision"?: number,"theme"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [

                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "account_context":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"read_lesson_teaching":
{ Args: { "target_course_id": string,"target_lesson_id": string,"target_version_id": string }; Returns: Json
                           },
"read_workspace":
{ Args: { "target_course_id": string }; Returns: Json
                           },
"save_evidence":
{ Args: { "command": Json }; Returns: Json
                           },
"save_navigation":
{ Args: { "command": Json }; Returns: Json
                           },
"save_note":
{ Args: { "command": Json }; Returns: Json
                           },
"save_preferences":
{ Args: { "command": Json }; Returns: Json
                           },
"save_profile_name":
{ Args: { "command": Json }; Returns: Json
                           },
"save_reflection":
{ Args: { "command": Json }; Returns: Json
                           },
"set_checklist":
{ Args: { "command": Json }; Returns: Json
                           },
"set_lesson_status":
{ Args: { "command": Json }; Returns: Json
                           },
"set_review_flag":
{ Args: { "command": Json }; Returns: Json
                           },
"start_lesson":
{ Args: { "command": Json }; Returns: Json
                           },
"touch_resume":
{ Args: { "command": Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {

          }
        }
} as const
