-- CreateIndex
CREATE INDEX "applications_user_id_applied_at_id_idx" ON "applications"("user_id", "applied_at" DESC, "id" DESC);
