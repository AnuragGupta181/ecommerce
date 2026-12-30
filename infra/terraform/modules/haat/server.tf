data "aws_ssm_parameter" "ami" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
}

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
  name               = "${local.name}-server"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume.json
}

resource "aws_iam_role_policy_attachment" "session_manager" {
  role       = aws_iam_role.server.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

data "aws_iam_policy_document" "server" {
  statement {
    sid       = "ReadOwnSettings"
    actions   = ["ssm:GetParametersByPath"]
    resources = ["arn:aws:ssm:${local.arn_suffix}:parameter${local.ssm_path}/*"]
  }

  # The Session Manager policy above allows reading every parameter in the account by name. Without
  # this deny, the staging server could read production secrets.
  statement {
    sid    = "NeverReadOtherSettings"
    effect = "Deny"
    actions = [
      "ssm:GetParameter",
      "ssm:GetParameters",
      "ssm:GetParametersByPath",
      "ssm:GetParameterHistory",
    ]
    not_resources = [
      "arn:aws:ssm:${local.arn_suffix}:parameter${local.ssm_path}/*",
      "arn:aws:ssm:${data.aws_region.current.region}::parameter/aws/service/*",
    ]
  }

  statement {
    sid       = "RegistryLogin"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    sid       = "PullImages"
    actions   = ["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer", "ecr:BatchCheckLayerAvailability"]
    resources = [for repo in aws_ecr_repository.app : repo.arn]
  }

  statement {
    sid       = "SendMetrics"
    actions   = ["cloudwatch:PutMetricData"]
    resources = ["*"]

    condition {
      test     = "StringEquals"
      variable = "cloudwatch:namespace"
      values   = [local.name]
    }
  }
}

resource "aws_iam_role_policy" "server" {
  name   = "haat"
  role   = aws_iam_role.server.id
  policy = data.aws_iam_policy_document.server.json
}

resource "aws_iam_instance_profile" "server" {
  name = "${local.name}-server"
  role = aws_iam_role.server.name
}

resource "aws_instance" "server" {
  ami                     = data.aws_ssm_parameter.ami.value
  instance_type           = var.instance_type
  subnet_id               = aws_subnet.public[0].id
  vpc_security_group_ids  = [aws_security_group.server.id]
  iam_instance_profile    = aws_iam_instance_profile.server.name
  disable_api_termination = true

  # LF only: a Windows checkout can turn the script's line endings into ones Linux cannot run.
  user_data = replace(templatefile("${path.module}/server-setup.sh.tftpl", {
    namespace = local.name
    region    = data.aws_region.current.region
  }), "\r\n", "\n")

  # Never a surprise bill: at zero credits the server slows down, and an alarm comes well before.
  credit_specification {
    cpu_credits = "standard"
  }

  # A hop limit of 1 keeps containers away from the server's AWS permissions.
  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  root_block_device {
    volume_type = "gp3"
    volume_size = var.root_volume_gb
    encrypted   = true
  }

  tags = { Name = local.name }

  lifecycle {
    # A new base image or setup script must not replace or restart a running server. Both apply
    # when the server is rebuilt on purpose (infra/README.md).
    ignore_changes = [ami, user_data]
  }
}
