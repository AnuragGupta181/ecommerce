# `api` also holds the tools image (migrations), tagged <release>-tools.
resource "aws_ecr_repository" "app" {
  for_each = toset(["api", "web", "portal"])

  name                 = "haat/${var.environment}/${each.key}"
  image_tag_mutability = "IMMUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecr_lifecycle_policy" "app" {
  for_each = aws_ecr_repository.app

  repository = each.value.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the last 10 releases for rollback"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = each.key == "api" ? 20 : 10
      }
      action = { type = "expire" }
    }]
  })
}
