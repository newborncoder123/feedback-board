data "aws_caller_identity" "current" {}

locals {
  boundary_arn = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:policy/factory/factory-app-boundary"
}

# Server role: Session Manager only

data "aws_iam_policy_document" "ec2_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "server" {
  name                 = "feedback-board-${var.environment}-server"
  path                 = "/factory-app/"
  permissions_boundary = local.boundary_arn
  assume_role_policy   = data.aws_iam_policy_document.ec2_assume.json
}

resource "aws_iam_role_policy_attachment" "server_ssm" {
  role       = aws_iam_role.server.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "server" {
  name = "feedback-board-${var.environment}-server"
  path = "/factory-app/"
  role = aws_iam_role.server.name
}

# Snapshot role for Data Lifecycle Manager

data "aws_iam_policy_document" "dlm_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["dlm.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "snapshots" {
  name                 = "feedback-board-${var.environment}-snapshots"
  path                 = "/factory-app/"
  permissions_boundary = local.boundary_arn
  assume_role_policy   = data.aws_iam_policy_document.dlm_assume.json
}

resource "aws_iam_role_policy_attachment" "snapshots" {
  role       = aws_iam_role.snapshots.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSDataLifecycleManagerServiceRole"
}

# Daily snapshots of the server's disk, kept 7 days

resource "aws_dlm_lifecycle_policy" "daily" {
  description        = "feedback-board ${var.environment} daily disk snapshots, kept 7 days"
  execution_role_arn = aws_iam_role.snapshots.arn
  state              = "ENABLED"

  policy_details {
    resource_types = ["VOLUME"]

    target_tags = {
      backup = "daily-7d"
    }

    schedule {
      name = "daily"

      create_rule {
        interval      = 24
        interval_unit = "HOURS"
        times         = ["03:00"]
      }

      retain_rule {
        count = 7
      }

      copy_tags = true
    }
  }
}
